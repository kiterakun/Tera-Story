# PROJECT KNOWLEDGE BASE

**Generated:** 2026-05-16
**Updated:** 2026-12-05
**Branch:** master

## OVERVIEW
Tera-Story is an AI-powered interactive storytelling platform. Backend (Express + MongoDB/Mongoose + TypeScript) serves a REST API consumed by the React frontend (Vite + TailwindCSS + Zustand). AI agents (writer, image, context, support, map) generate narrative content via the Vercel AI SDK. The system features a 4-level geographic hierarchy (World > Continent > Region > Location), dynamic stat system with pool type (HP/MP current/max) and object type (nested properties), entity archiving, organization/faction system, and a game-like UI panel.

## STRUCTURE
```
Tera-Story/
├── backend/           # Express REST API server
│   └── src/
│       ├── agents/    # AI agents (writer, image, context, support, map)
│       │   ├── contextAgent.ts   # Story state analysis + context builder
│       │   ├── writerAgent.ts    # Two-pass narrative generation (prose + tools)
│       │   ├── supportAgent.ts   # World/character enrichment + whispers
│       │   ├── imageAgent.ts     # Image generation queue
│       │   ├── mapAgent.ts       # World map + location generation
│       │   └── prompts/          # LLM prompt templates (XML/MD)
│       ├── config/    # Database & app configuration
│       ├── jobs/      # Scheduled jobs (dailyReset)
│       ├── middleware/ # Auth, error handling, uploads
│       ├── migrations/ # Dependency-free migration runner + numbered migrations
│       ├── models/    # Mongoose schemas (30 models)
│       ├── providers/ # LLM provider setup (OpenAI, Gemini, Anthropic)
│       ├── routes/    # API route modules (31)
│       ├── scripts/   # CLI entrypoints (migrate, seed)
│       ├── seed/      # World templates (seed/worldTemplates/) + demo seed (seed/demo/)
│       ├── services/  # Business logic layer
│       │   ├── story/           # Refactored story helpers (postChapterEffects, chapterPreparation)
│       ├── tools/     # Vercel AI SDK tools (16 tools)
│       ├── types/     # TypeScript interfaces
│       ├── utils/     # Shared helpers (ownership, logger, jsonExtractor, AppError)
│       ├── v1/        # Versioned API (share tokens + response envelope)
│       └── __tests__/ # Vitest tests
├── frontend/          # React SPA
│   └── src/
│       ├── components/ # Reusable UI components
│       │   ├── Layout/         # App shell: TopNav, WorldContextBar, PlaythroughContextBar, MobileContextNav, UserMenu, MobileMenu, ThemeToggle
│       │   ├── game/           # GamePanel + GameShell + 8 tab components (Character/Companions/Inventory/Relationships/Map/Organizations/Archive/Director) — special items live in the Inventory tab
│       │   ├── story-reader/   # Modularized reader (ReaderHeader, ReaderContent, ReaderMobileNav, ReaderContextDock, ProtagonistGuard)
│       │   ├── world-create/   # World creation components (ResourceTemplateEditor, SpecialItemTemplateEditor, AiWorldGenerator, WorldBasicInfoForm, MapSelectionStep, CreationOverlay)
│       │   ├── echoes/         # Echo indicator + list
│       │   ├── progression/    # Level badge, XP bar, panel, modal
│       │   ├── daily/          # Daily check-in modal, quests widget, streak badge, hub strip
│       │   ├── social/         # Leaderboard, share menu, privacy settings
│       │   ├── fate/           # Peek modal, fateThreadTokens
│       │   ├── whispers/       # Whispers modal
│       │   ├── DynamicStatDisplay.tsx  # Shared stat renderer (supports displayFormat)
│       │   ├── ChapterStatusOverlay.tsx # Chapter status UI states
│       │   └── MobileDrawer.tsx        # Reusable mobile drawer
│       ├── design-system/ # Design tokens + primitives
│       │   ├── tokens/         # themes/ (one file per theme + template.ts + README.md; 4 themes × 37 tokens), contract.ts (TOKEN_KEYS, contrast helpers)
│       │   ├── colors.ts       # Rarity/status/relationship/fate/node palettes (all CSS var() or token classes)
│       │   ├── Modal.tsx       # Accessible dialog primitive (focus trap, ESC, scrim)
│       │   ├── Button.tsx, Card.tsx, Badge.tsx, EntityCard.tsx, Drawer.tsx, Spinner.tsx
│       │   └── index.ts        # Barrel export
│       ├── pages/     # Route pages (lazy-loaded)
│       ├── stores/    # Zustand state stores (auth, story, settings, ui, draft)
│       ├── services/  # Axios-based API client functions
│       ├── hooks/     # Custom React hooks (useWhispers, useEchoes, useProgression, useChapterGeneration, etc.)
│       ├── types/     # TypeScript entity interfaces (entities, story, combat, theme)
│       ├── i18n/      # Internationalization (EN/VI, TypeScript modules per namespace)
│       └── utils/     # Helper functions (themeBridge, url)
└── .sisyphus/         # Agent workspace (do not modify manually)
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Add API endpoint | `backend/src/routes/` | One file per resource group |
| Add AI behavior | `backend/src/agents/` | Each agent has system prompt in `prompts/` |
| Add game mechanic tool | `backend/src/tools/` | Vercel AI SDK `tool()` with Zod schema |
| Add database schema | `backend/src/models/` | Mongoose schemas with TypeScript interfaces |
| Add frontend page | `frontend/src/pages/` | Auto-registered via React.lazy in App.tsx |
| Add global state | `frontend/src/stores/` | Zustand stores with persist middleware |
| Add API client | `frontend/src/services/` | Axios-based API functions |
| Add UI component | `frontend/src/components/` | TailwindCSS + Lucide icons |
| Add translation | `frontend/src/i18n/` | Key-value; EN, VI |
| Add custom hook | `frontend/src/hooks/` | State + API call patterns |

## CORE SYSTEMS

### Dynamic Stat System
Characters, Items, SpecialItems, Locations, and Organizations have `dynamicStats: IDynamicStat[]` where each stat is `{ k, v, t, maxV?, children? }`. Stats are initialized from World `resourceTemplates` (for characters), `locationResourceTemplates` (for locations), or `organizationTemplates` (for organizations).

**Stat types:** `number` | `text` | `progress` | `enum` | `pool` | `object`
- **displayFormat**: Template string (e.g. `"{v} HP"`, `"{v} gold"`) used in `ResourceTemplate` to format numeric stats. Supports `{v}` placeholder.
- **pool**: Has `v` (current) + `maxV` (current maximum). Example: HP 80/100. Agent can update both. If `maxV` decreases, `v` auto-clamps.
- **progress**: Like number but rendered as a progress bar (0-100 scale).
- **enum**: Must pick from `resourceTemplate.options[]`.
- **object**: Has `children: IDynamicStat[]` for nested sub-properties. Supports multi-level nesting. Agent uses dot notation for updates (e.g., `"equipment.weapon"`).

### Entity Archive System
Characters, Items, SpecialItems, and Locations have `archivedAt: Date | null`. Pre-query hooks auto-filter `archivedAt: null` so archived entities are excluded from agent context. Archive viewer queries use `{ archivedAt: { $ne: null } }` to bypass.

- **Auto-archive**: Agent calls `archiveEntity` tool for dead/consumed/irrelevant entities.
- **Manual archive**: User can archive/restore via `GamePanel > Archive` tab.
- **Restore**: `POST /api/archive/:playthroughId/restore` sets `archivedAt = null`.

### Organization System
Organizations (factions, guilds, kingdoms, cults, etc.) are entities that enrich world-building. They have `dynamicStats`, `memberIds` (character references), `goals`, `structure`, and `status` (active/disbanded/hidden). Organizations can be created during world setup via `organizationTemplates` or by the AI writer agent during gameplay.

- **World templates**: `organizationTemplates` on World model define org types with default stats.
- **Agent tools**: `createOrganization` and `updateOrganization` tools allow the writer agent to create/update organizations.
- **Membership**: `memberIds` links characters to organizations. Agent can add/remove members.
- **Archive**: Organizations support `archivedAt` like other entities.

### Character Extended Fields
Characters have: `name`, `description`, `role`, `status`, `dynamicStats`, `background` (backstory), `personality` (traits), `goals` (motivations), `appearance` (physical description), `archivedAt`, `deletedAt`.

### Two-Pass Writer Agent
1. **Pass 1 (WRITE)**: Pure prose generation, no tools. 800-1500 words. Uses entity markup `[[char:Name]]`, `[[item:Name:rarity]]`, `[[special:Name:rarity]]`, `[[org:Name]]`.
2. **Pass 2 (TOOLS)**: Analyzes chapter, calls all game-state tools in a single step. 16 tools available. `generateChoices` is part of Pass 2 (not a separate pass). If the model omits choices, a retry runs, then a best-effort LLM call in the target language, then a static en/vi fallback.
3. **Choices**: 3-4 reader choices with optional `travelTo` for location travel, with retry + fallback if the model omits them.

### Context Window, Arc Continuity & Model Check
- **Full-arc reading**: `contextAgent` reads the **whole current arc** by default (`recentChapterLimit` only caps it for tests). The context size uses the **real `usage.inputTokens`** from the context-agent response (persisted as `metadata.contextTokens`) — never a raw `words×2.5` / `chars/4` estimate.
- **Model context window**: `IAgentConfig.contextWindow` (per agent) is stored in `UserSettings`. `POST /api/settings/check-model` (`modelCheckService.checkModel`) pings the model and resolves the context window from the provider (Gemini `inputTokenLimit`, OpenRouter/OpenAI-compatible `context_length`); OpenAI/Anthropic return `null` → the Settings UI forces manual entry. Frontend: Settings → AI → **Check Model** button + **Context Window** input.
- **Overflow guard (no auto-summarize)**: `statefulOrchestrator` pre-flight reads the last real token count for the arc; if `≥ 0.7 × contextWindow` it pauses as `awaiting_user` code `arc_context_full` (reader must summarize the arc or switch model). A mid-chapter context-overflow error (`agentRetryService.isContextOverflowError`) does **not** retry → `awaiting_user` code `context_exceeded`. `contextWindow` null → no block (banner falls back to 200k).
- **Arc-end nudge**: `services/story/arcPhase.ts` `getArcPhase` returns `'ending'` at `≥30` chapters; writer + context get an instruction to wrap up the arc within 1–3 chapters. Reader banner shows the summarize hint at `≥0.7×contextWindow` **or** `≥30` chapters.
- **New-arc bridge**: when the current arc has no chapters yet (`arcChapterCount === 0`), `contextAgent` loads the **final chapter of the most recent completed arc** (labeled `[End of previous arc — Chapter N]`) and `writerAgent` adds a "continue seamlessly" instruction, so the first chapter of a new arc flows directly from the previous arc's ending. `isColdStart` is true only when there is no bridge and no chapter.

### Resumable Generation State Machine
Every chapter generation is tracked by a durable `ChapterGenerationState` document (`backend/src/models/ChapterGenerationState.ts`) with phases `context → writing → tools → post_effects → travel → complete`. The stateful orchestrator (`backend/src/services/story/statefulOrchestrator.ts`) drives these phases; `storyOrchestrator.ts` is now a thin re-export shim.
- **Auto-retry**: `agentRetryService.withAgentRetry()` runs each phase with 1 initial attempt + 3 retries (exponential backoff). Each attempt logs to `EventLog`.
- **Pause for user**: after retries exhaust, the state becomes `awaiting_user` with a detailed `error` (failed phase, provider, model, message).
- **Resume**: `POST /api/story/resume` reloads the user's current `UserSettings.aiSettings` (so model/provider changes apply immediately) and re-runs only the failed phase onward — completed phases are skipped (idempotent). Before the tools phase re-runs, entities with `createdInChapterId` for that chapter are deleted and choices cleared.
- **`postChapterEffects`** accepts a per-chapter effects tracker persisted on the state (`appliedEffects`), so XP/quests/echoes/story cards are not double-applied on resume.
- Frontend: `useChapterGeneration.resumeChapter()`, `ChapterStatusOverlay` `awaiting-user` state, and polling of `GET /api/story/:id/generation-state`.

### Event Log
`EventLog` (`backend/src/models/EventLog.ts`) is a per-playthrough audit trail of every agent action (chapter started/completed/failed, phase events, tool calls, XP, echoes, errors, retries). Soft-deleted via `deletedAt`. Routes: `GET/DELETE /api/playthroughs/:id/events`, `DELETE /api/events/:eventId`. Frontend: `EventLogPanel` (floating button in the reader) with filters, pagination, and delete. All copy is i18n (en/vi) under the `eventLog` namespace.

### Playthrough Premise
Playthroughs can have an optional `premise` field describing the player's desired story direction. The context agent includes this premise in the story context, and the writer agent follows it when generating chapters.

### Protagonist-First Flow
Playthrough creation requires a protagonist character before any chapter can be generated. Both `storyOrchestrator.generateChapter()` and `generateChapterStream()` enforce this guard.

### Language System
User language is stored in `UserSettings.language` (default `'en'`). Injected into all agent prompts via `{{language}}` template variable. Agents produce all content (names, descriptions, tool args) in the user's language.

### 4-Level Geography
World > Continent > Region > Location. Top 3 levels are world-level (shared). Location is playthrough-specific. Player position tracked via `playthrough.currentLocationId`.

### Theme System (v2 — 4 themes × 37 tokens)
The frontend ships 4 themes: `mist` (default, light) | `dusk` (warm dark) | `library` (aged paper) | `moon` (cool dark). Switched via `data-theme` attribute on `<html>`. The backend `UserSettings.theme` enum is FROZEN at 5 legacy values (light/dark/cyberpunk/sepia/abyssal); `frontend/src/utils/themeBridge.ts` maps between them.

Themes live in `design-system/tokens/themes/` — one file per theme (`mist.ts`/`dusk.ts`/`library.ts`/`moon.ts`) + `template.ts` (copy-paste starter) + `README.md` (how to add a color/theme) + `index.ts` (registry). `tokens/themes.ts` is a re-export shim.

Each theme defines 37 tokens (enforced by contract test in `__tests__/design-system/tokens.test.ts`):
- **Surfaces**: `bg`, `surface`, `surface-2`
- **Text**: `ink`, `ink-2`, `line`
- **Accent**: `accent`, `accent-ink`, `accent-soft`, `secondary`
- **Semantic**: `success`/`success-soft`, `warning`/`warning-soft`, `danger`/`danger-soft`, `info`/`info-soft`
- **Highlight**: `highlight`/`highlight-soft` (romance/mentor/epic)
- **Muted**: `muted`/`muted-soft` (placeholder/inactive)
- **Overlay**: `overlay` (scrim base)
- **Context hues**: `arcane`/`nature`/`ember`/`frost` (+ `-soft`) — extra hues to color-match narrative contexts (magic/wild/fire/ice) without reusing a semantic status color
- **Rarity**: `rar-common`/`rar-uncommon`/`rar-rare`/`rar-epic`/`rar-legendary` + soft variants

**Rules:**
- Components NEVER use hardcoded Tailwind color classes (`text-emerald-400`, `bg-red-500`, etc.). Always use semantic token classes (`text-success`, `bg-danger-soft`, etc.).
- Canvas/SVG may use `var(--token)` strings directly (modern canvas accepts them).
- `design-system/colors.ts` is the single source of truth for rarity/status/relationship/fate/node palettes.
- Local theme (`uiStore`) is source of truth; server theme is seeded once on boot via `useRef` guard in `App.tsx`.

### World Templates, Migrations & Demo Seed
- **World templates**: `backend/src/seed/worldTemplates/` — one file per template (20 total) plus `index.ts` (`WORLD_TEMPLATE_LIST`, `WORLD_TEMPLATES`) and `types.ts`. `POST /api/worlds/from-template` creates the world **and** its `organizationTemplates` as real organizations. Frontend: gallery (`WorldTemplatesPage`) + detail (`WorldTemplateDetailPage`).
- **Migration runner**: `backend/src/migrations/` (`runner.ts`, `model.ts`, numbered `NNN-*.ts`). Dependency-free, filename-ordered, recorded so re-runs are no-ops. CLI: `npm run migrate` (`backend/src/scripts/migrate.ts`).
- **Demo seed**: `backend/src/seed/demo/` — idempotent, fixed ObjectIds (`ids.ts`), covers achievements, story cards, friendships, users, a demo world. CLI: `npm run seed` (`backend/src/scripts/seed.ts`). Refuses to run when `NODE_ENV=production` unless `--force`.

## CODE MAP
| Symbol | Type | Location | Role |
|--------|------|----------|------|
| `app` | Express App | `backend/src/index.ts` | Main server bootstrap |
| `verifyPlaythroughOwnership` | Helper | `backend/src/utils/ownership.ts` | Shared ownership guard for playthrough-scoped routes |
| `storyOrchestrator` | Module | `backend/src/services/storyOrchestrator.ts` | Thin re-export shim over `statefulOrchestrator` |
| `postChapterEffects` | Helper | `backend/src/services/story/postChapterEffects.ts` | XP, quests, echoes, achievements after chapter |
| `chapterPreparation` | Helper | `backend/src/services/story/chapterPreparation.ts` | Validation, settings, arc setup for generation |
| `CombatService` | Class | `backend/src/services/combatService.ts` | Combat mechanics |
| `progressionService` | Module | `backend/src/services/progressionService.ts` | XP/level curve, stat increments |
| `characterService` | Module | `backend/src/services/characterService.ts` | Stat init, validation, pool type |
| `writerAgent` | Agent | `backend/src/agents/writerAgent.ts` | Two-pass narrative + tools |
| `contextAgent` | Agent | `backend/src/agents/contextAgent.ts` | Story state analysis + context JSON |
| `supportAgent` | Agent | `backend/src/agents/supportAgent.ts` | World/character enrichment + whispers |
| `mapAgent` | Agent | `backend/src/agents/mapAgent.ts` | World map + location generation |
| `imageAgent` | Agent | `backend/src/agents/imageAgent.ts` | Image generation queue |
| `archiveEntity` | Tool | `backend/src/tools/archiveEntity.ts` | Archive dead/consumed entities |
| `updateLocationStats` | Tool | `backend/src/tools/updateLocationStats.ts` | Update location dynamicStats |
| `updateStats` | Tool | `backend/src/tools/updateStats.ts` | Update character stats (incl. pool maxV) |
| `createCharacter` | Tool | `backend/src/tools/createCharacter.ts` | Create NPC with stats + extended fields |
| `createItem` | Tool | `backend/src/tools/createItem.ts` | Create story items |
| `createSpecialItem` | Tool | `backend/src/tools/createSpecialItem.ts` | Create abilities/skills |
| `discoverLocation` | Tool | `backend/src/tools/discoverLocation.ts` | Create new map locations |
| `updateEntityStatus` | Tool | `backend/src/tools/updateEntityStatus.ts` | Change entity status |
| `updateRelationship` | Tool | `backend/src/tools/updateRelationship.ts` | Manage character relationships |
| `plantConsequence` | Tool | `backend/src/tools/plantConsequence.ts` | Plant delayed consequence seeds |
| `initiateCombat` | Tool | `backend/src/tools/initiateCombat.ts` | Start combat encounter |
| `generateChoices` | Tool | `backend/src/tools/generateChoices.ts` | Set reader choices |
| `summarizeArc` | Tool | `backend/src/tools/summarizeArc.ts` | Summarize and complete arc |
| `createOrganization` | Tool | `backend/src/tools/createOrganization.ts` | Create organization/faction |
| `updateOrganization` | Tool | `backend/src/tools/updateOrganization.ts` | Update organization stats/members |
| `archiveRouter` | Router | `backend/src/routes/archive.ts` | Archive list + restore |
| `friendsRouter` | Router | `backend/src/routes/friends.ts` | Friends, requests, blocked users, block/unblock |
| `leaderboardRouter` | Router | `backend/src/routes/leaderboard.ts` | Friends/global leaderboards with period normalization |
| `shareRouter` | Router | `backend/src/v1/share.ts` | V1 playthrough share tokens and public snapshots |
| `organizationsRouter` | Router | `backend/src/routes/organizations.ts` | Organization CRUD |
| `Character` | Model | `backend/src/models/Character.ts` | Characters with extended fields + archive |
| `Item` | Model | `backend/src/models/Item.ts` | Items with archive |
| `SpecialItem` | Model | `backend/src/models/SpecialItem.ts` | Abilities with archive |
| `Location` | Model | `backend/src/models/Location.ts` | Locations with dynamicStats + archive |
| `World` | Model | `backend/src/models/World.ts` | World with resourceTemplates + locationResourceTemplates + organizationTemplates |
| `Organization` | Model | `backend/src/models/Organization.ts` | Organizations/factions with dynamicStats + members |
| `organizationService` | Module | `backend/src/services/organizationService.ts` | Organization stat initialization |
| `organizationApi` | API Client | `frontend/src/services/organizationApi.ts` | Organization API calls |
| `DynamicStatDisplay` | Component | `frontend/src/components/DynamicStatDisplay.tsx` | Shared stat renderer (all types) |
| `ChapterStatusOverlay` | Component | `frontend/src/components/ChapterStatusOverlay.tsx` | Chapter status UI states |
| `MobileDrawer` | Component | `frontend/src/components/MobileDrawer.tsx` | Reusable mobile drawer |
| `ResourceTemplateEditor` | Component | `frontend/src/components/world-create/ResourceTemplateEditor.tsx` | Resource template editor |
| `AiWorldGenerator` | Component | `frontend/src/components/world-create/AiWorldGenerator.tsx` | AI-assisted world generator |
| `SpecialItemTemplateEditor` | Component | `frontend/src/components/world-create/SpecialItemTemplateEditor.tsx` | Special item template editor |
| `ReaderHeader` | Component | `frontend/src/components/story-reader/ReaderHeader.tsx` | Chapter navigation header |
| `ReaderContent` | Component | `frontend/src/components/story-reader/ReaderContent.tsx` | Main story text, combat, and choices |
| `ReaderMobileNav` | Component | `frontend/src/components/story-reader/ReaderMobileNav.tsx` | Mobile drawers for navigation/RPG state |
| `ProtagonistGuard` | Component | `frontend/src/components/story-reader/ProtagonistGuard.tsx` | Prevents play without a character |
| `GamePanel` | Component | `frontend/src/components/game/GamePanel.tsx` | 8-tab game interface (special items in Inventory) |
| `GameShell` | Component | `frontend/src/components/game/GameShell.tsx` | Tab navigation shell for GamePanel |
| `GamePanelContent` | Component | `frontend/src/components/game/GamePanelContent.tsx` | Routes active tab to tab component |
| `CharacterTab` | Component | `frontend/src/components/game/tabs/CharacterTab.tsx` | GamePanel character tab |
| `CompanionsTab` | Component | `frontend/src/components/game/tabs/CompanionsTab.tsx` | GamePanel companions tab |
| `InventoryTab` | Component | `frontend/src/components/game/tabs/InventoryTab.tsx` | GamePanel inventory tab |
| `AbilitiesTab` | Component | `frontend/src/components/game/tabs/AbilitiesTab.tsx` | GamePanel abilities tab |
| `RelationshipsTab` | Component | `frontend/src/components/game/tabs/RelationshipsTab.tsx` | GamePanel relationships tab |
| `MapTab` | Component | `frontend/src/components/game/tabs/MapTab.tsx` | GamePanel map tab |
| `OrganizationsTab` | Component | `frontend/src/components/game/tabs/OrganizationsTab.tsx` | GamePanel organizations tab |
| `ArchiveTab` | Component | `frontend/src/components/game/tabs/ArchiveTab.tsx` | GamePanel archive tab |
| `DirectorTabContent` | Component | `frontend/src/components/game/DirectorTabContent.tsx` | GamePanel director tab |
| `ReaderContextDock` | Component | `frontend/src/components/story-reader/ReaderContextDock.tsx` | Reader right rail: protagonist pools, roster, echoes, whispers |
| `RPGPanel` | Component | `frontend/src/components/RPGPanel.tsx` | Stats/Inventory/Abilities/Relations tabs (tablet drawer) |
| `RPGDrawer` | Component | `frontend/src/components/RPGDrawer.tsx` | Mobile RPG drawer wrapper |
| `PrivacySettings` | Component | `frontend/src/components/social/PrivacySettings.tsx` | Privacy toggles + visibility selects (tokenised) |
| `DailyCheckInModal` | Component | `frontend/src/components/daily/DailyCheckInModal.tsx` | Daily check-in (uses Modal title prop) |
| `HubDailyStrip` | Component | `frontend/src/components/daily/HubDailyStrip.tsx` | Daily/progress/quests band on /worlds |
| `WhispersModal` | Component | `frontend/src/components/whispers/WhispersModal.tsx` | Whispers display modal |
| `EntityDetailModal` | Component | `frontend/src/components/EntityDetailModal.tsx` | Entity detail with extended fields |
| `CharacterCard` | Component | `frontend/src/components/CharacterCard.tsx` | Character card with pool stats |
| `archiveApi` | API Client | `frontend/src/services/archiveApi.ts` | Archive API calls |
| `useArchive` | Hook | `frontend/src/hooks/useArchive.ts` | Archive state + restore |
| `useMap` | Hook | `frontend/src/hooks/useMap.ts` | Map context + locations |
| `App` | Component | `frontend/src/App.tsx` | Root with lazy routes |
| `useAuthStore` | Store | `frontend/src/stores/authStore.ts` | Auth state (persisted) |
| `useStoryStore` | Store | `frontend/src/stores/storyStore.ts` | Narrative state |
| `useSettingsStore` | Store | `frontend/src/stores/settingsStore.ts` | App settings + i18n |
| `Echo` | Model | `backend/src/models/Echo.ts` | Delayed consequence tracking |
| `WhispersCache` | Model | `backend/src/models/WhispersCache.ts` | AI-generated world whispers |
| `StoryCard` | Model | `backend/src/models/StoryCard.ts` | Pivotal scene collectible card |
| `Achievement` | Model | `backend/src/models/Achievement.ts` | Achievement definitions |
| `UserAchievement` | Model | `backend/src/models/UserAchievement.ts` | Player achievement progress |
| `CombatEncounter` | Model | `backend/src/models/CombatEncounter.ts` | Active combat state |
| `Relationship` | Model | `backend/src/models/Relationship.ts` | Character relationship graph |
| `ConsequenceSeed` | Model | `backend/src/models/ConsequenceSeed.ts` | Delayed consequence seeds |
| `DailyLogin` | Model | `backend/src/models/DailyLogin.ts` | Daily login streak |
| `DailyQuest` | Model | `backend/src/models/DailyQuest.ts` | Daily quest objectives |
| `Friendship` | Model | `backend/src/models/Friendship.ts` | Friend relationship, pending requests, accepted friends, blocked users |
| `friendsApi` | API Client | `frontend/src/services/friendsApi.ts` | Friends, requests, blocked users, block/unblock API calls |
| `leaderboardApi` | API Client | `frontend/src/services/leaderboardApi.ts` | Leaderboard API client using `/leaderboard/:type` |
| `ShareMenu` | Component | `frontend/src/components/social/ShareMenu.tsx` | Generates `/share/:token` share links (v1 tokens only) |
| `LeaderboardWidget` | Component | `frontend/src/components/social/LeaderboardWidget.tsx` | Social leaderboard UI with friends/global and weekly/all-time toggles |
| `Modal` | Primitive | `frontend/src/design-system/Modal.tsx` | Accessible dialog (focus trap, ESC, scrim, portal). Always pass `title` prop. |
| `THEME_TOKENS` | Contract | `frontend/src/design-system/tokens/themes/` | 4 themes × 37 tokens (one file per theme + template + README); single source of truth for theme values |
| `TOKEN_KEYS` | Contract | `frontend/src/design-system/tokens/contract.ts` | Enumerates all 34 token keys; used by parity test |
| `RARITY_STYLES` | Palette | `frontend/src/design-system/colors.ts` | Rarity/status/relationship/fate/node color maps (all CSS var() or token classes) |
| `themeBridge` | Utils | `frontend/src/utils/themeBridge.ts` | Maps 4 UI themes ↔ frozen backend enum; clamps unknown values |
| `WhispersCache` | Model | `backend/src/models/WhispersCache.ts` | AI-generated world whispers (7-day TTL). `relatedEntityId` is ObjectId. |
| `whispersRouter` | Router | `backend/src/routes/whispers.ts` | Whisper generation + cache. Sanitizes non-ObjectId `relatedEntityId` from LLM. |

## CONVENTIONS
- **TypeScript strict** everywhere — `noUncheckedIndexedAccess` enabled
- **Mongoose**: Use `returnDocument: 'after'` (not `new: true`), add `.lean()` to read-only queries
- **Path aliases**: `@/` maps to `src/` in both backend and frontend
- **Imports**: Named exports preferred; use path aliases
- **Error handling**: Backend uses custom error classes (AppError, NotFoundError, etc.) via errorHandler middleware
- **API responses**: Consistent JSON shape `{ status, data, message }`; `/api/v1` uses `responseEnvelope` for JSON and keeps file/binary `res.send()` responses passthrough
- **State management**: Zustand with `persist` middleware for settings/auth
- **Styling**: TailwindCSS v4 utility classes; 4 themes × 37 tokens. NEVER hardcode colors — use semantic token classes.
- **Git commits**: `type: description` format (feat, fix, refactor, chore)
- **AI Tools**: Factory pattern `makeXxxTool(params)` returning Vercel AI SDK `tool()` with Zod schemas
- **Soft delete**: Pre-query hooks auto-filter `deletedAt: null` and `archivedAt: null`
- **SSE events**: Real-time updates via Server-Sent Events for entity changes
- **LLM output sanitization**: When caching LLM-generated data with ObjectId fields (e.g. whispers `relatedEntityId`), sanitize non-ObjectId values (slugs) before persisting to avoid CastError.

## SECURITY (enforced)
- **Ownership checks**: every playthrough-scoped resource (items, special items, relationships, chapters, arcs, organizations, combat, whispers, echoes) verifies the caller owns the playthrough via `backend/src/utils/ownership.ts` `verifyPlaythroughOwnership()`. Standalone `/api/items/:id`, `/api/special-items/:id`, `/api/relationships/:id`, `/api/chapters/:id`, `/api/arcs/:arcId/chapters` all check ownership — never trust the id alone.
- **Server-side progression**: XP/quest/achievement mutations derive `userId` from the JWT (`req.user.id`), never from the request body. `POST /api/user/xp` is disabled in production (dev/test only). `POST /api/achievements/check` and `POST /api/daily/quest/progress` ignore any body `userId`.
- **SSE auth**: `GET /api/events/user` reads the `id` claim (tokens are signed with `id`, not `userId`); `GET /api/events/:playthroughId` verifies playthrough ownership before subscribing.
- **Session refresh (no premature logout)**: the access-token cookie and JWT share a 15-minute lifetime, so the cookie can expire first and the server replies `401 {code:'token_expired'}` even for "No token provided" (`middleware/auth.ts`). The frontend interceptor (`services/api.ts` `requestNeedsRefresh`) treats **every** non-auth 401 as a refresh candidate, refreshes once, and retries the original request (one extra retry on a refresh race) before logging out. `/auth/refresh` clears the stale cookies (`clearAuthCookies`) when the refresh token is expired/invalid. Refresh token lifetime is 7 days — re-login after that is expected.
- **Idempotency**: combat `xpAwarded` is persisted in the same atomic `$set` that ends the encounter; achievement unlock is a conditional `updateOne({ unlockedAt: null })` (only `modifiedCount === 1` awards XP); `postChapterEffects` uses mark-before-do with rollback.
- **Rate limiting**: `authLimiter` (auth), `apiLimiter` (general), `storyLimiter` (generation).

## APPROVED FRONTEND ADDITIONS (UI rebuild 2026)

The default rule "DO NOT add new dependencies without discussion" stays in force. The project owner approved (2026-12-01) these exceptions for the UI/UX rebuild, because the new soft-material design language needs self-hosted typography and the old rule blocked it:

| Package | Lý do được duyệt |
|---|---|
| `@fontsource/fraunces` | Display/heading face (token `--font-display`), self-hosted, subset latin + vietnamese |
| `@fontsource/newsreader` | Reading prose face (token `--font-read`), self-hosted |
| `@fontsource/dm-sans` | UI face (token `--font-ui`), self-hosted |
| `@fontsource/lora` | Alternative reading face (Settings → Typography), self-hosted, full vietnamese subset |

Rules:

- Install exact versions; import the **weight-level** CSS (`<face>/<weight>.css`) from the JS entry `frontend/src/main.tsx` (NOT `index.css` — Tailwind v4 does not rebase the package `url()` there, so fonts 404 in production). The weight-level file ships a real `unicode-range` per subset, which is what makes Vietnamese diacritics render correctly.
- Any other new dependency (Radix/shadcn primitives, `framer-motion`/`motion`, form/state library, CSS framework, backend deps) needs orchestrator approval first; the approval must be recorded in `Plan/progress.json` `notes` for the step that installs it.
- The old 5 theme enum in backend stays frozen. New UI theme IDs (`mist`, `dusk`, `library`, `moon`) map to it via `frontend/src/utils/themeBridge.ts`.

## ANTI-PATTERNS (THIS PROJECT)
- **DO NOT** use `new: true` in Mongoose — use `returnDocument: 'after'`
- **DO NOT** suppress types with `as any`, `@ts-ignore`, or `@ts-expect-error`
- **DO NOT** use `flex-shrink-0` — use `shrink-0` (Tailwind v4)
- **DO NOT** use hardcoded Tailwind color classes (`text-emerald-400`, `bg-red-500/10`, etc.) — use semantic token classes (`text-success`, `bg-danger-soft`, etc.)
- **DO NOT** add new dependencies without discussion
- **DO NOT** remove existing tests to make test suite pass
- **DO NOT** create trivial/background characters in tools — only significant recurring NPCs
- **DO NOT** create overly common special items — they must be unique and story-relevant
- **DO NOT** use `Modal` without a `title` prop — the absolute close button overlaps content

## COMMANDS
```bash
# Backend
cd backend
npm run dev        # Start dev server (ts-node-dev)
npm run build      # Compile TypeScript
npm run lint       # ESLint
npm test           # Run tests (Vitest)
npm run test:watch # Watch mode

# Frontend
cd frontend
npm run dev        # Start Vite dev server
npm run build      # Production build
npm run lint       # ESLint
npm test           # Run tests
```

## NOTES
- CI: GitHub Actions (`.github/workflows/ci.yml`) runs lint + test + build for backend and frontend on Node 22
- No Docker setup — consider for deployment
- Backend tests use MongoDB Memory Server
- AI agents resolve per-user provider keys from `UserSettings.aiSettings` (encrypted with `ENCRYPTION_KEY`), not server env vars — see `providers/registry.ts`
- **API key retention on edit**: the API returns a masked key (`sk-****1234` / `****`). Both layers treat a masked key as "no change": the frontend `settingsStore.updateAIConfig` strips it from the payload, and the backend `PUT /api/settings/ai` (`isMaskedApiKey`) keeps the stored key instead of encrypting the mask over it — so editing only the model/baseUrl never wipes the key.
- Image generation uses an in-memory queue system (single iterative drainer, no recursion). Providers: OpenAI-compatible `/images/generations` (openai/custom) and NVIDIA NIM (`nvidia` → `POST {baseUrl}/{model}`, default base `https://ai.api.nvidia.com/v1/genai`, e.g. model `black-forest-labs/flux-3-image-klein`); NVIDIA responses parsed from `artifacts[].base64` / `image` / `b64_json` / `url`.
- i18n supports English and Vietnamese via custom `useTranslation()` hook (no external lib)
- Writer agent uses `{{language}}` template variable for language-aware prompt rendering
- Backend: 686 tests across 59 files; Frontend: 911 tests across 119 files
- Leaderboard weekly windows use UTC (Monday 00:00 UTC) to match dailyService
