import fs from "fs";
import path from "path";
import { decrypt } from "../services/encryption";
import { generateImage as aiGenerateImage } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { IImageConfig } from "../types/user.types";
import { emit } from "../services/sseManager";
import { cloudinaryEnabled, uploadImageBuffer } from "../services/cloudinary";

export interface ImageErrorPayload {
  entityType: string;
  entityId: string;
  error: string;
  retryCount: number;
  nextRetryAt?: string;
  timestamp: string;
}

const UPLOADS_BASE = path.join(__dirname, "../../uploads/images");

function ensureLocalUploadDirs(): void {
  fs.mkdirSync(path.join(UPLOADS_BASE, "character"), { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_BASE, "item"), { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_BASE, "special-item"), { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_BASE, "world"), { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_BASE, "organization"), { recursive: true });
}

type EntityType = "character" | "item" | "special-item" | "world" | "organization";

export interface ImageJobDetails {
  name: string;
  description: string;
  rarity?: string;
  category?: string;
}

export interface WorldContext {
  name: string;
  description: string;
  genre: string;
}

// ── Size per entity type ──────────────────────────────────────────────
// DALL-E 3 / OpenAI: 1024x1024 | 1024x1792 | 1792x1024
// DALL-E 2 & many providers: 256x256 | 512x512 | 1024x1024
function getImageSize(
  entityType: EntityType,
  model: string,
  provider: string,
): string {
  // OpenAI (DALL-E 3 / gpt-image) and Google image models render wide sizes;
  // other providers fall back to square.
  const isOpenAI =
    provider === "openai" ||
    provider === "google" ||
    model.includes("dall-e") ||
    model.includes("gpt-image");

  switch (entityType) {
    case "world":
      // World hero art is a landscape panorama (matches the "Panoramic
      // landscape vista" prompt). OpenAI renders 1792x1024; other providers
      // fall back to square 1024x1024.
      return isOpenAI ? "1792x1024" : "1024x1024";
    default:
      return "1024x1024"; // Square for characters/items/abilities/organizations
  }
}

// ── Genre → visual style mapping ──────────────────────────────────────
const GENRE_STYLE_MAP: Record<string, string> = {
  fantasy:
    "high fantasy art style, medieval magical world, enchanted atmosphere",
  "sci-fi":
    "science fiction concept art, futuristic technology, neon-lit cyberpunk or space-age aesthetic",
  wuxia:
    "Chinese martial arts painting style, xianxia cultivation aesthetic, ink wash and ethereal atmosphere",
  modern:
    "contemporary realistic style, modern urban setting, photorealistic rendering",
  custom: "detailed digital art, rich atmospheric rendering",
};

// ── Shared game-art asset style ───────────────────────────────────────
// Appended to EVERY prompt so all images in a playthrough read as one
// cohesive "Game Art / Art Assets" set — same rendering, lighting and finish.
// Composition/background clauses (centered bust, dark void, clean emblem
// field, sweeping vista) deliberately live in each entity branch below: a
// single shared "isolated on a clean simple background / single focal
// subject" fought the world panorama and crest compositions.
const GAME_ART_STYLE =
  "Game art asset in a consistent, professional digital-illustration style: " +
  "cohesive art direction, controlled harmonious color palette, soft dramatic " +
  "lighting, crisp high detail, painterly RPG finish, sharp focus, game-ready " +
  "quality that matches the rest of the game's art assets";

// ── Front-loaded "no text" directive ──────────────────────────────────
// Diffusion models weight the FIRST tokens most, so lead with the constraint
// instead of burying it at the end (where it was being ignored).
const NO_TEXT_LEAD =
  "A completely text-free game art image, zero typography. " +
  "Absolutely no text, no letters, no words, no numbers, no writing, no calligraphy, " +
  "no runes, no glyphs, no captions, no labels, no logos, no watermark, no signature.";

// ── Hard "no text" rule (repeated at the end for good measure) ────────
// Image models love to burn in words; forbid all lettering/labels/UI so the
// art stays clean and reusable as a game asset.
const NO_TEXT_RULE =
  "No text, no watermark, no letters, no words, no numbers, no captions, no labels, " +
  "no logos, no signature, no border, no frame, no user interface, no HUD";

// ── Centralized prompt builder ────────────────────────────────────────
// Free-form entity text is capped + whitespace-normalized here: long
// narrative descriptions (backstory, goals, history) dilute the visual
// subject and bloat every prompt. Callers compose the visual fields into
// `description` (e.g. description + appearance for characters), so this is
// the single choke point. Cut at a word boundary where possible.
const MAX_PROMPT_DETAILS_CHARS = 400;
function clampPromptDetails(text: string): string {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (normalized.length <= MAX_PROMPT_DETAILS_CHARS) return normalized;
  const cut = normalized.slice(0, MAX_PROMPT_DETAILS_CHARS);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trim();
}

function buildImagePrompt(
  entityDetails: ImageJobDetails,
  entityType: EntityType,
  worldContext: WorldContext,
): string {
  const genreStyle =
    GENRE_STYLE_MAP[worldContext.genre] || GENRE_STYLE_MAP.custom;
  const details = clampPromptDetails(entityDetails.description);
  const worldHint = worldContext.description
    ? `World setting: "${worldContext.name}" — ${worldContext.description.slice(0, 150)}.`
    : `World setting: "${worldContext.name}".`;
  // Organizations are rendered as ONE consistent subject — a centered crest
  // (square avatar in lists/details) — never a coin-flip between emblem and
  // headquarters scene. `category` carries the org type (guild/cult/...).
  const orgCategory = entityDetails.category?.trim();
  const orgSubject = orgCategory
    ? `Organization crest emblem for a ${orgCategory}, centered: ${entityDetails.name}.`
    : `Organization crest emblem, centered: ${entityDetails.name}.`;

  switch (entityType) {
    case "character":
      return [
        NO_TEXT_LEAD,
        `Character portrait, close-up bust shot facing the viewer: ${entityDetails.name}.`,
        details,
        worldHint,
        `Art direction: ${genreStyle}. Centered bust portrait, clean simple background. ${GAME_ART_STYLE}.`,
        `${NO_TEXT_RULE}, single subject only.`,
      ]
        .filter(Boolean)
        .join(" ");

    case "item":
      return [
        NO_TEXT_LEAD,
        `Single item illustration, centered on dark background: ${entityDetails.name}.`,
        details,
        entityDetails.rarity
          ? `${entityDetails.rarity} tier quality glow.`
          : "",
        worldHint,
        `Art direction: ${genreStyle}. RPG inventory icon, single centered object. ${GAME_ART_STYLE}.`,
        `${NO_TEXT_RULE}, no hands, no characters.`,
      ]
        .filter(Boolean)
        .join(" ");

    case "special-item":
      return [
        NO_TEXT_LEAD,
        `Magical ability icon${entityDetails.category ? ` (${entityDetails.category})` : ""}, centered glowing effect on dark background: ${entityDetails.name}.`,
        details,
        entityDetails.rarity ? `${entityDetails.rarity} tier quality.` : "",
        worldHint,
        `Art direction: ${genreStyle}. Ethereal energy visualization, mystical RPG skill icon. ${GAME_ART_STYLE}.`,
        `${NO_TEXT_RULE}, no characters.`,
      ]
        .filter(Boolean)
        .join(" ");

    case "world":
      // No worldHint here: for the world entity itself, entityDetails IS the
      // world (name + description), so the hint only repeated both verbatim.
      return [
        NO_TEXT_LEAD,
        `Panoramic landscape vista, epic establishing hero shot of the realm of ${entityDetails.name}.`,
        details,
        `Genre: ${worldContext.genre}.`,
        `Art direction: ${genreStyle}. Wide establishing composition, epic scale, sweeping scenery, layered atmospheric depth, concept art, cinematic composition, matte-painting finish. ${GAME_ART_STYLE}.`,
        `${NO_TEXT_RULE}, no title, no typography, no signage, no runes, no glyphs, no characters.`,
      ]
        .filter(Boolean)
        .join(" ");

    case "organization":
      return [
        NO_TEXT_LEAD,
        orgSubject,
        details,
        worldHint,
        `Art direction: ${genreStyle}. Professional RPG crest design, symmetric centered emblem on a clean simple background. ${GAME_ART_STYLE}.`,
        `${NO_TEXT_RULE}, no people.`,
      ]
        .filter(Boolean)
        .join(" ");
  }
}

// ── Minimal fallback prompt ───────────────────────────────────────────
// Used only when a provider's safety filter rejects the rich prompt (e.g. NVIDIA
// returns finishReason=CONTENT_FILTERED with an empty artifact). Short + safe so
// it passes the filter while still asking for a text-free game-art asset.
function buildMinimalImagePrompt(
  entityDetails: ImageJobDetails,
  entityType: EntityType,
  worldContext: WorldContext,
): string {
  const genreStyle =
    GENRE_STYLE_MAP[worldContext.genre] || GENRE_STYLE_MAP.custom;
  let subject: string;
  switch (entityType) {
    case "character":
      subject = `Character portrait of ${entityDetails.name}`;
      break;
    case "item":
      subject = `Item illustration of ${entityDetails.name}`;
      break;
    case "special-item":
      subject = `Magical ability icon of ${entityDetails.name}`;
      break;
    case "world":
      subject = `Panoramic landscape vista of the realm of ${entityDetails.name}`;
      break;
    case "organization":
      subject = `Organization emblem of ${entityDetails.name}`;
      break;
  }
  return `${subject}. ${genreStyle}. Consistent game art asset, no text, no watermark, no letters, no title, no UI.`;
}

// ── Generic fallback prompt (no entity name/description) ──────────────
// Last resort when even the minimal prompt is filtered — the entity's name or
// description is likely tripping the safety filter (or the account is being
// rate-limited). Uses only a generic subject + genre so nothing entity-specific
// can be flagged.
function buildGenericImagePrompt(
  entityType: EntityType,
  worldContext: WorldContext,
): string {
  const genreStyle =
    GENRE_STYLE_MAP[worldContext.genre] || GENRE_STYLE_MAP.custom;
  let subject: string;
  switch (entityType) {
    case "world":
      subject = "A sweeping panoramic landscape";
      break;
    case "item":
      subject = "A single magical item";
      break;
    case "special-item":
      subject = "A glowing magical ability icon";
      break;
    case "organization":
      subject = "An organization crest";
      break;
    default:
      subject = "A character portrait";
      break;
  }
  return `${subject}. ${genreStyle}. Consistent game art asset, no text, no watermark, no letters.`;
}

async function derivePlaythroughId(entityType: EntityType, entityId: string): Promise<string | undefined> {
  if (entityType === "character") {
    const { Character } = await import("../models/Character");
    const character = await Character.findById(entityId).select("playthroughId").lean();
    return character?.playthroughId?.toString();
  }

  if (entityType === "item") {
    const { Item } = await import("../models/Item");
    const item = await Item.findById(entityId).select("playthroughId").lean();
    return item?.playthroughId?.toString();
  }

  if (entityType === "special-item") {
    const { SpecialItem } = await import("../models/SpecialItem");
    const specialItem = await SpecialItem.findById(entityId).select("playthroughId").lean();
    return specialItem?.playthroughId?.toString();
  }

  if (entityType === "organization") {
    const { Organization } = await import("../models/Organization");
    const organization = await Organization.findById(entityId).select("playthroughId").lean();
    return organization?.playthroughId?.toString();
  }

  return undefined;
}

/** Parse an OpenAI-style "WxH" size into numbers (NVIDIA needs width/height). */
function parseSize(size: string): { width: number; height: number } {
  const [w, h] = size.split("x").map((n) => parseInt(n, 10));
  return { width: w || 1024, height: h || 1024 };
}

/** Pull a base64 image out of the various NVIDIA response shapes. */
function extractNvidiaBase64(result: Record<string, unknown>): string | undefined {
  // NIM native: { artifacts: [{ base64 }] }
  const artifacts = result.artifacts;
  if (Array.isArray(artifacts)) {
    const first = artifacts[0] as { base64?: unknown } | undefined;
    if (first && typeof first.base64 === "string") return first.base64;
  }
  // OpenAI-compatible: { data: [{ b64_json }] } (or a single object)
  const data = result.data;
  if (Array.isArray(data)) {
    const first = data[0] as { b64_json?: unknown } | undefined;
    if (first && typeof first.b64_json === "string") return first.b64_json;
  } else if (data && typeof data === "object") {
    const b = (data as { b64_json?: unknown }).b64_json;
    if (typeof b === "string") return b;
  }
  // Top-level b64_json
  if (typeof result.b64_json === "string") return result.b64_json;
  // `image` as a data URI or raw base64 (no http url)
  if (typeof result.image === "string" && !/^https?:\/\//.test(result.image)) {
    return result.image;
  }
  // { images: ["<base64>"] } or { images: [{ url: "<base64>" }] }
  const images = result.images;
  if (Array.isArray(images)) {
    const first = images[0];
    if (typeof first === "string" && !/^https?:\/\//.test(first)) return first;
    if (first && typeof first === "object") {
      const u = (first as { url?: unknown }).url;
      if (typeof u === "string" && !/^https?:\/\//.test(u)) return u;
    }
  }
  return undefined;
}

/** Pull an image URL out of the various NVIDIA response shapes. */
function extractNvidiaUrl(result: Record<string, unknown>): string | undefined {
  if (typeof result.image === "string" && /^https?:\/\//.test(result.image)) return result.image;
  if (typeof result.url === "string") return result.url;
  // OpenAI-compatible: { data: [{ url }] } (or a single object)
  const data = result.data;
  if (Array.isArray(data)) {
    const first = data[0] as { url?: unknown } | undefined;
    if (first && typeof first.url === "string") return first.url;
  } else if (data && typeof data === "object") {
    const u = (data as { url?: unknown }).url;
    if (typeof u === "string") return u;
  }
  const artifacts = result.artifacts;
  if (Array.isArray(artifacts)) {
    const first = artifacts[0] as { url?: unknown } | undefined;
    if (first && typeof first.url === "string") return first.url;
  }
  const images = result.images;
  if (Array.isArray(images)) {
    const first = images[0];
    if (typeof first === "string" && /^https?:\/\//.test(first)) return first;
    if (first && typeof first === "object") {
      const u = (first as { url?: unknown }).url;
      if (typeof u === "string" && /^https?:\/\//.test(u)) return u;
    }
  }
  return undefined;
}

/**
 * Generate an image via an NVIDIA NIM image endpoint (e.g. FLUX.3 Klein).
 * Endpoint: `${baseUrl}/${model}` (default base https://ai.api.nvidia.com/v1/genai).
 * Auth: Bearer <apiKey>. Payload: { prompt, width, height, steps }.
 * Response shapes vary: artifacts[].base64 (NIM) | data[].b64_json (OpenAI-compatible)
 * | image (base64/url) | b64_json | url | images[]. If the safety filter returns an
 * empty artifact (finishReason=CONTENT_FILTERED), retry once with a minimal prompt.
 */
async function generateNvidiaImage(
  imageConfig: IImageConfig,
  model: string,
  prompt: string,
  fallbackPrompt: string,
  genericPrompt: string,
  size: string,
  apiKey: string,
): Promise<Buffer> {
  const base = (imageConfig.baseUrl || "https://ai.api.nvidia.com/v1/genai").replace(/\/+$/, "");
  const endpoint = `${base}/${model.replace(/^\/+/, "")}`;
  const { width, height } = parseSize(size);

  const request = (body: Record<string, unknown>) =>
    fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

  const baseBody: Record<string, unknown> = { width, height, steps: 50 };
  const run = async (body: Record<string, unknown>): Promise<Record<string, unknown>> => {
    const resp = await request(body);
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => "");
      const errorMsg = `NVIDIA image error (${resp.status}): ${errBody.slice(0, 200)}`;
      console.error(`[Image] ${errorMsg}`);
      throw new Error(errorMsg);
    }
    return (await resp.json()) as Record<string, unknown>;
  };
  const finishReasonOf = (r: Record<string, unknown>): string | undefined => {
    const artifacts = r.artifacts;
    return Array.isArray(artifacts) && artifacts[0]
      ? ((artifacts[0] as { finishReason?: unknown }).finishReason as string | undefined)
      : undefined;
  };

  let result = await run({ ...baseBody, prompt });
  let b64 = extractNvidiaBase64(result);
  let url = extractNvidiaUrl(result);

  // Tier 2: short minimal prompt (still names the entity).
  if (!b64 && !url) {
    console.warn(
      `[Image] NVIDIA returned no image (finishReason=${String(finishReasonOf(result) ?? "none")}); retrying with a minimal prompt`,
    );
    result = await run({ ...baseBody, prompt: fallbackPrompt });
    b64 = extractNvidiaBase64(result);
    url = extractNvidiaUrl(result);
  }

  // Tier 3: generic prompt (no entity name/description) — last resort when the
  // name/description trips the filter or the account is being rate-limited.
  if (!b64 && !url) {
    console.warn(
      `[Image] minimal prompt also filtered (finishReason=${String(finishReasonOf(result) ?? "none")}); retrying with a generic prompt`,
    );
    result = await run({ ...baseBody, prompt: genericPrompt });
    b64 = extractNvidiaBase64(result);
    url = extractNvidiaUrl(result);
  }

  if (b64) {
    const base64Data = b64.replace(/^data:image\/\w+;base64,/, "");
    return Buffer.from(base64Data, "base64");
  }

  if (url) {
    let imageResponse = await fetch(url);
    if (imageResponse.status === 401) {
      imageResponse = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
    }
    if (!imageResponse.ok) {
      const errorMsg = `Failed to download NVIDIA image: HTTP ${imageResponse.status}`;
      console.error(`[Image] ${errorMsg}`);
      throw new Error(errorMsg);
    }
    return Buffer.from(await imageResponse.arrayBuffer());
  }

  const errorMsg = "NVIDIA image response contained no base64 image or URL";
  // Log the actual shape so an unexpected response format is diagnosable.
  const keys = Object.keys(result).join(",");
  const preview = JSON.stringify(result).slice(0, 400);
  console.error(`[Image] ${errorMsg}; keys=[${keys}] body=${preview}`);
  throw new Error(errorMsg);
}

/**
 * Generate an image via a Google image model (Gemini image / Imagen) through
 * the AI SDK. Google image models take `aspectRatio` instead of `size`.
 */
async function generateGoogleImage(
  imageConfig: IImageConfig,
  model: string,
  prompt: string,
  size: string,
  apiKey: string,
): Promise<Buffer> {
  const google = createGoogleGenerativeAI({
    apiKey: apiKey || undefined,
    baseURL: imageConfig.baseUrl,
  });
  const aspectRatio = size === "1792x1024" ? "16:9" : "1:1";
  const { image } = await aiGenerateImage({
    model: google.image(model),
    prompt,
    aspectRatio,
  });
  if (!image?.base64) {
    throw new Error("Google image generation returned no image data");
  }
  return Buffer.from(image.base64.replace(/^data:image\/\w+;base64,/, ""), "base64");
}

/**
 * Generate an image via the OpenAI-compatible images API — the real OpenAI
 * endpoint (`openai`) or any user-supplied OpenAI-compatible endpoint
 * (`custom`, requires a baseUrl). Prompt is built internally from entity
 * details + world context. Caller does NOT await — errors are logged, not thrown.
 */
export async function generateImage(
  entityDetails: ImageJobDetails,
  entityType: EntityType,
  entityId: string,
  worldContext: WorldContext,
  imageConfig: IImageConfig,
): Promise<void> {
  try {
    const apiKey = imageConfig.apiKey ? decrypt(imageConfig.apiKey) : "";
    const model = imageConfig.model || "dall-e-3";

    const prompt = buildImagePrompt(entityDetails, entityType, worldContext);
    const size = getImageSize(entityType, model, imageConfig.provider);

    console.log(
      `[Image] Generating entity=${entityType}/${entityId} size=${size} model=${model} provider=${imageConfig.provider}`,
    );

    let buffer: Buffer;

    if (imageConfig.provider === "nvidia") {
      const fallbackPrompt = buildMinimalImagePrompt(entityDetails, entityType, worldContext);
      const genericPrompt = buildGenericImagePrompt(entityType, worldContext);
      buffer = await generateNvidiaImage(imageConfig, model, prompt, fallbackPrompt, genericPrompt, size, apiKey);
    } else if (imageConfig.provider === "google") {
      buffer = await generateGoogleImage(imageConfig, model, prompt, size, apiKey);
    } else if (imageConfig.provider === "openai" || imageConfig.provider === "custom") {
      // `custom` = any OpenAI-compatible endpoint; like the LLM custom
      // provider it has no default host, so a baseUrl is required. Unlike
      // `openai`, only standard OpenAI image parameters are sent — strict
      // OpenAI-compatible queues reject extras such as num_inference_steps.
      if (imageConfig.provider === "custom" && !imageConfig.baseUrl?.trim()) {
        throw new Error("Custom image provider requires a baseUrl");
      }
      const baseUrl = imageConfig.baseUrl || "https://api.openai.com/v1";
      const endpoint = `${baseUrl.replace(/\/+$/, "")}/images/generations`;
      const requestBody: Record<string, unknown> = { model, prompt, n: 1, size };
      if (imageConfig.provider === "openai") {
        requestBody.num_inference_steps = 4; // Mid-level steps for good quality without long wait
        requestBody.response_format = "url";
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        const errorMsg = `Image API error (${response.status}): ${errorBody.slice(0, 200)}`;
        console.error(`[Image] ${errorMsg}`);
        throw new Error(errorMsg);
      }

      const result = (await response.json()) as {
        data: Array<{ url?: string; b64_json?: string }>;
      };

      const providerImageUrl = result.data?.[0]?.url;
      const b64Json = result.data?.[0]?.b64_json;

      if (providerImageUrl) {
        // Download image bytes with optional auth fallback
        // Some providers (OpenRouter, Azure) return URLs that require the API token
        // OpenAI DALL-E returns pre-signed URLs that don't need auth
        let imageResponse = await fetch(providerImageUrl);

        // If 401, retry with Bearer token
        if (imageResponse.status === 401) {
          console.log(`[Image] URL returned 401, retrying with auth token...`);
          imageResponse = await fetch(providerImageUrl, {
            headers: {
              Authorization: `Bearer ${apiKey}`,
            },
          });
        }

        if (!imageResponse.ok) {
          const errorMsg = `Failed to download image: HTTP ${imageResponse.status}`;
          console.error(`[Image] ${errorMsg}`);
          throw new Error(errorMsg);
        }

        buffer = Buffer.from(await imageResponse.arrayBuffer());
      } else if (b64Json) {
        // Some providers might return a data URI prefix, remove it if present
        const base64Data = b64Json.replace(/^data:image\/\w+;base64,/, "");
        buffer = Buffer.from(base64Data, "base64");
      } else {
        const errorMsg = "Image generation returned no URL and no b64_json";
        console.error(`[Image] ${errorMsg}`);
        throw new Error(errorMsg);
      }
    } else {
      throw new Error(
        `Unsupported image provider "${imageConfig.provider}". Image generation supports openai, google, nvidia, and custom only.`,
      );
    }

    let imageUrl: string;

    if (cloudinaryEnabled()) {
      imageUrl = await uploadImageBuffer(buffer, entityType, entityId);
      console.log(`[Image] Generated entity=${entityType}/${entityId} url=${imageUrl} size=${size}`);
    } else {
      ensureLocalUploadDirs();
      const filePath = path.join(UPLOADS_BASE, entityType, `${entityId}.png`);
      fs.writeFileSync(filePath, buffer);
      imageUrl = `/uploads/images/${entityType}/${entityId}.png`;
      console.log(`[Image] Generated entity=${entityType}/${entityId} url=${imageUrl} size=${size}`);
    }

    // Update entity document imageUrl field
    if (entityType === "character") {
      const { Character } = await import("../models/Character");
      await Character.findByIdAndUpdate(entityId, { imageUrl });
    } else if (entityType === "item") {
      const { Item } = await import("../models/Item");
      await Item.findByIdAndUpdate(entityId, { imageUrl });
    } else if (entityType === "special-item") {
      const { SpecialItem } = await import("../models/SpecialItem");
      await SpecialItem.findByIdAndUpdate(entityId, { imageUrl });
    } else if (entityType === "world") {
      const { World } = await import("../models/World");
      await World.findByIdAndUpdate(entityId, { imageUrl });
    } else if (entityType === "organization") {
      const { Organization } = await import("../models/Organization");
      await Organization.findByIdAndUpdate(entityId, { imageUrl });
    }

    // Derive playthroughId from entity lookup for SSE
    const derivedPlaythroughId = await derivePlaythroughId(entityType, entityId);
    if (derivedPlaythroughId) {
      emit(derivedPlaythroughId, 'image:completed', { entityType, entityId, imageUrl });
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`[Image] Generation failed for ${entityType}/${entityId} (name="${entityDetails.name}"): ${errorMsg}`);

    const payload: ImageErrorPayload = {
      entityType,
      entityId,
      error: errorMsg,
      retryCount: 0,
      timestamp: new Date().toISOString(),
    };

    try {
      const derivedPlaythroughId = await derivePlaythroughId(entityType, entityId);
      if (derivedPlaythroughId) {
        emit(derivedPlaythroughId, 'image:failed', payload);
      }
    } catch {
      // Entity not found or invalid ID — skip SSE notification
    }

    throw error;
  }
}
