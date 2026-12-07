import { generateImage, ImageJobDetails, WorldContext } from '../../agents/imageAgent';
import type { IImageConfig } from '../../types/user.types';

vi.mock('ai', () => ({
  generateImage: vi.fn(async () => ({
    image: { base64: Buffer.from('google-png-bytes').toString('base64') },
  })),
}));

vi.mock('fs', () => ({
  default: { mkdirSync: vi.fn(), writeFileSync: vi.fn() },
  mkdirSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

vi.mock('../../services/encryption', () => ({
  decrypt: vi.fn((s: string) => s),
}));

vi.mock('../../services/sseManager', () => ({
  emit: vi.fn(),
}));

const mockFetch = vi.fn();
global.fetch = mockFetch as unknown as typeof fetch;

function fakeImageConfig(overrides?: Partial<IImageConfig>): IImageConfig {
  return {
    provider: 'openai',
    model: 'dall-e-3',
    apiKey: 'fake-key',
    ...overrides,
  };
}

function mockSuccessResponseWithBytes(prompt: string) {
  mockFetch
    .mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: [{ url: `https://example.com/generated.png?prompt=${encodeURIComponent(prompt)}` }] }),
    })
    .mockResolvedValueOnce({
      ok: true,
      arrayBuffer: () => Promise.resolve(Buffer.from('fake-png-bytes')),
    });
}

describe('generateImage — prompt building via fetch spy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function extractPrompt(): string | undefined {
    const call = mockFetch.mock.calls[0];
    if (!call || !call[1]?.body) return undefined;
    const body = JSON.parse(call[1].body as string);
    return body?.prompt;
  }

  const baseDetails: ImageJobDetails = {
    name: 'TestEntity',
    description: 'A test entity description',
  };

  const baseWorld: WorldContext = {
    name: 'Eldoria',
    description: 'A land of ancient magic.',
    genre: 'fantasy',
  };

  it('generates character prompt with fantasy genre style keywords', async () => {
    mockSuccessResponseWithBytes('Aria portrait');

    await expect(generateImage(
      { ...baseDetails, name: 'Aria' },
      'character',
      '507f1f77bcf86cd799439011',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toBeDefined();
    expect(prompt).toContain('Character portrait');
    expect(prompt).toContain('Centered bust portrait, clean simple background');
    expect(prompt).toContain('single subject only');
    expect(prompt).toContain('Aria');
    expect(prompt).toContain('high fantasy art style');
    expect(prompt).toContain('Eldoria');
    expect(prompt).toContain('No text, no watermark');
  });

  it('includes rarity in item prompt when provided', async () => {
    mockSuccessResponseWithBytes('Excalibur item');

    await expect(generateImage(
      { name: 'Excalibur', description: 'Legendary sword', rarity: 'legendary' },
      'item',
      '507f1f77bcf86cd799439012',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('Single item illustration');
    expect(prompt).toContain('Excalibur');
    expect(prompt).toContain('legendary tier quality glow');
    expect(prompt).toContain('RPG inventory icon');
  });

  it('omits rarity phrase when rarity is absent in item prompt', async () => {
    mockSuccessResponseWithBytes('Potion item');

    await expect(generateImage(
      { name: 'Potion', description: 'A healing potion' },
      'item',
      '507f1f77bcf86cd799439013',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).not.toContain('tier quality glow');
    expect(prompt).not.toContain('tier quality.');
  });

  it('generates special-item prompt with category and rarity', async () => {
    mockSuccessResponseWithBytes('Fireball special');

    await expect(generateImage(
      {
        name: 'Fireball',
        description: 'Launch a fireball',
        category: 'Spell',
        rarity: 'epic',
      },
      'special-item',
      '507f1f77bcf86cd799439014',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('Magical ability icon');
    expect(prompt).toContain('Fireball');
    expect(prompt).toContain('Magical ability icon (Spell)');
    expect(prompt).not.toContain('Category:');
    expect(prompt).toContain('epic tier quality');
    expect(prompt).toContain('Ethereal energy visualization');
  });

  it('generates world prompt with genre in the prompt', async () => {
    mockSuccessResponseWithBytes('Avalon world');

    await expect(generateImage(
      { name: 'Avalon', description: 'Mystic island' },
      'world',
      '507f1f77bcf86cd799439015',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('Panoramic landscape vista');
    expect(prompt).toContain('Avalon');
    expect(prompt).toContain('Genre: fantasy');
    expect(prompt).toContain('epic scale');
    expect(prompt).toContain('cinematic composition');
    expect(prompt).toContain('no characters');
    // The world entity IS the world context: its description appears once
    // (as the subject details), not repeated via the world-setting hint.
    expect(prompt.split('Mystic island').length - 1).toBe(1);
    expect(prompt).toContain('Wide establishing composition');
    // World art must not bake in a title / lettering.
    expect(prompt).toContain('no letters');
    expect(prompt).toContain('no title');
    expect(prompt).toContain('no typography');
  });

  it('generates organization crest prompt with the org type as category', async () => {
    mockSuccessResponseWithBytes('Azure Guild crest');

    await expect(generateImage(
      { name: 'Azure Guild', description: 'A merchants guild controlling the trade routes', category: 'guild' },
      'organization',
      '507f1f77bcf86cd79943d011',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('Organization crest emblem for a guild');
    expect(prompt).toContain('symmetric centered emblem on a clean simple background');
    // One consistent crest subject — no emblem-or-headquarters coin flip.
    expect(prompt).not.toContain('headquarters');
  });

  it('generates organization crest prompt without a category', async () => {
    mockSuccessResponseWithBytes('Silent Order crest');

    await expect(generateImage(
      { name: 'Silent Order', description: 'A secretive order of oath-bound knights' },
      'organization',
      '507f1f77bcf86cd79943d012',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('Organization crest emblem, centered: Silent Order');
  });

  it('caps overlong entity descriptions in the prompt', async () => {
    const longDescription = `${'word '.repeat(200)}TAILMARKER`;
    mockSuccessResponseWithBytes('Verbose hero');

    await expect(generateImage(
      { name: 'Verbose', description: longDescription },
      'character',
      '507f1f77bcf86cd79943d013',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('word word');
    expect(prompt).not.toContain('TAILMARKER');
    expect(prompt!.length).toBeLessThan(1400);
  });

  it('uses sci-fi style for sci-fi genre', async () => {
    const sciFiWorld: WorldContext = {
      name: 'Neo Tokyo',
      description: 'A neon-lit metropolis.',
      genre: 'sci-fi',
    };
    mockSuccessResponseWithBytes('Cyborg sci-fi');

    await expect(generateImage(
      { name: 'Cyborg', description: 'Half machine' },
      'character',
      '507f1f77bcf86cd799439016',
      sciFiWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('science fiction concept art');
    expect(prompt).toContain('Neo Tokyo');
  });

  it('uses wuxia style for wuxia genre', async () => {
    const wuxiaWorld: WorldContext = {
      name: 'Jianghu',
      description: 'Martial world',
      genre: 'wuxia',
    };
    mockSuccessResponseWithBytes('Sword Saint wuxia');

    await expect(generateImage(
      { name: 'Sword Saint', description: 'Master of the blade' },
      'character',
      '507f1f77bcf86cd799439017',
      wuxiaWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('Chinese martial arts painting style');
    expect(prompt).toContain('Jianghu');
  });

  it('uses modern realistic style for modern genre', async () => {
    const modernWorld: WorldContext = {
      name: 'City 17',
      description: 'Urban sprawl.',
      genre: 'modern',
    };
    mockSuccessResponseWithBytes('Officer modern');

    await expect(generateImage(
      { name: 'Officer', description: 'City cop' },
      'character',
      '507f1f77bcf86cd799439018',
      modernWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('contemporary realistic style');
  });

  it('falls back to custom genre style for unknown genre', async () => {
    const unknownWorld: WorldContext = {
      name: 'Unknown',
      description: '',
      genre: 'custom',
    };
    mockSuccessResponseWithBytes('Mystery custom');

    await expect(generateImage(
      { name: 'Mystery', description: 'Unknown entity' },
      'character',
      '507f1f77bcf86cd799439019',
      unknownWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    expect(prompt).toContain('detailed digital art');
  });

  it('enforces the shared game-art asset style and a strict no-text rule', async () => {
    mockSuccessResponseWithBytes('Rune Blade item');

    await expect(generateImage(
      { name: 'Rune Blade', description: 'A glowing rune blade', rarity: 'rare' },
      'item',
      '507f1f77bcf86cd799439099',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const prompt = extractPrompt();
    // Consistent "Game Art / Art Assets" styling…
    expect(prompt).toMatch(/game art asset/i);
    // Composition now lives per entity type, not in the shared style string.
    expect(prompt).toContain('single centered object');
    expect(prompt).not.toContain('isolated on a clean simple background');
    // …and a strict no-text rule so no lettering is baked into the image.
    expect(prompt).toContain('no letters');
    expect(prompt).toContain('no words');
    expect(prompt).toContain('no watermark');
    expect(prompt).toContain('no user interface');
  });

  it('throws error when API returns non-ok response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      text: () => Promise.resolve('Rate limit exceeded'),
    });

    await expect(generateImage(
      baseDetails,
      'character',
      '507f1f77bcf86cd79943901a',
      baseWorld,
      fakeImageConfig(),
    )).rejects.toThrow('Image API error (429): Rate limit exceeded');
  });

  it('throws error when download fails', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: [{ url: 'https://example.com/image.png' }] }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
      });

    await expect(generateImage(
      baseDetails,
      'character',
      '507f1f77bcf86cd79943901b',
      baseWorld,
      fakeImageConfig(),
    )).rejects.toThrow('Failed to download image: HTTP 404');
  });

  it('nvidia provider: posts to /{model} with width/height/steps and decodes base64', async () => {
    const pngB64 = Buffer.from('fake-png-bytes').toString('base64');
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ artifacts: [{ base64: pngB64 }] }),
    });

    await expect(generateImage(
      { ...baseDetails, name: 'Tu Tien Nam' },
      'character',
      '507f1f77bcf86cd79943a011',
      baseWorld,
      fakeImageConfig({
        provider: 'nvidia',
        model: 'black-forest-labs/flux-3-image-klein',
        apiKey: 'nvapi-test',
      }),
    )).resolves.toBeUndefined();

    const call = mockFetch.mock.calls[0]!;
    const url = call[0] as string;
    const opts = call[1] as { headers: Record<string, string>; body: string };
    expect(url).toBe('https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux-3-image-klein');
    expect(opts.headers.Authorization).toBe('Bearer nvapi-test');
    const body = JSON.parse(opts.body) as { prompt: string; width: number; height: number; steps: number };
    expect(body.width).toBe(1024);
    expect(body.height).toBe(1024);
    expect(body.steps).toBe(50);
    expect(body.prompt).toContain('Character portrait');
  });

  it('nvidia provider: retries with a minimal prompt when the safety filter blocks the rich one (CONTENT_FILTERED)', async () => {
    const pngB64 = Buffer.from('fake-png-bytes').toString('base64');
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ artifacts: [{ base64: '', finishReason: 'CONTENT_FILTERED' }] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ artifacts: [{ base64: pngB64 }] }),
      });

    await expect(generateImage(
      { ...baseDetails, name: 'Filtered World' },
      'world',
      '507f1f77bcf86cd7994fc011',
      baseWorld,
      fakeImageConfig({ provider: 'nvidia', model: 'black-forest-labs/flux-3-image-klein', apiKey: 'x' }),
    )).resolves.toBeUndefined();

    // First attempt used the rich prompt; the retry used the short fallback.
    const firstPrompt = (JSON.parse(mockFetch.mock.calls[0]![1]!.body as string) as { prompt: string }).prompt;
    const secondPrompt = (JSON.parse(mockFetch.mock.calls[1]![1]!.body as string) as { prompt: string }).prompt;
    expect(firstPrompt).toContain('text-free game art image');
    expect(secondPrompt).toContain('game art asset');
    expect(secondPrompt).toContain('no text');
    expect(secondPrompt.length).toBeLessThan(firstPrompt.length);
  });

  it('nvidia provider: falls back to a generic prompt when the minimal one is also filtered', async () => {
    const pngB64 = Buffer.from('fake-png-bytes').toString('base64');
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ artifacts: [{ base64: '', finishReason: 'CONTENT_FILTERED' }] }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ artifacts: [{ base64: '', finishReason: 'CONTENT_FILTERED' }] }) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ artifacts: [{ base64: pngB64 }] }) });

    await expect(generateImage(
      { ...baseDetails, name: 'Secret Name' },
      'character',
      '507f1f77bcf86cd7994fd011',
      baseWorld,
      fakeImageConfig({ provider: 'nvidia', model: 'black-forest-labs/flux-3-image-klein', apiKey: 'x' }),
    )).resolves.toBeUndefined();

    // The third (generic) attempt must not include the entity name.
    const thirdPrompt = (JSON.parse(mockFetch.mock.calls[2]![1]!.body as string) as { prompt: string }).prompt;
    expect(thirdPrompt).toContain('game art asset');
    expect(thirdPrompt).not.toContain('Secret Name');
  });

  it('nvidia provider: decodes OpenAI-style data[].b64_json responses', async () => {
    const pngB64 = Buffer.from('fake-png-bytes').toString('base64');
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: [{ b64_json: pngB64 }] }),
    });

    await expect(generateImage(
      { ...baseDetails, name: 'OpenAI Shape' },
      'world',
      '507f1f77bcf86cd7994fb011',
      baseWorld,
      fakeImageConfig({ provider: 'nvidia', model: 'black-forest-labs/flux-3-image-klein', apiKey: 'x' }),
    )).resolves.toBeUndefined();
  });

  it('nvidia provider: throws on non-ok response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      text: () => Promise.resolve('unauthorized'),
    });

    await expect(generateImage(
      baseDetails,
      'character',
      '507f1f77bcf86cd79943a022',
      baseWorld,
      fakeImageConfig({ provider: 'nvidia', model: 'black-forest-labs/flux-3-image-klein', apiKey: 'x' }),
    )).rejects.toThrow(/NVIDIA image error \(401\)/);
  });

  it('custom provider: posts standard OpenAI-compatible params to {baseUrl}/images/generations without num_inference_steps', async () => {
    mockSuccessResponseWithBytes('Custom hero');

    await expect(generateImage(
      { ...baseDetails, name: 'Custom Hero' },
      'character',
      '507f1f77bcf86cd79943c011',
      baseWorld,
      fakeImageConfig({
        provider: 'custom',
        model: 'flux-1-schnell',
        baseUrl: 'https://gateway.example/v1/',
        apiKey: 'cust-key',
      }),
    )).resolves.toBeUndefined();

    const call = mockFetch.mock.calls[0]!;
    expect(call[0]).toBe('https://gateway.example/v1/images/generations');
    const opts = call[1] as { headers: Record<string, string>; body: string };
    expect(opts.headers.Authorization).toBe('Bearer cust-key');
    const body = JSON.parse(opts.body) as Record<string, unknown>;
    expect(body).toMatchObject({ model: 'flux-1-schnell', n: 1, size: '1024x1024' });
    expect(body.prompt).toContain('Custom Hero');
    // Strict OpenAI-compatible queues reject non-standard parameters.
    expect(body).not.toHaveProperty('num_inference_steps');
    expect(body).not.toHaveProperty('response_format');
  });

  it('custom provider: requires a baseUrl', async () => {
    await expect(generateImage(
      baseDetails,
      'character',
      '507f1f77bcf86cd79943c012',
      baseWorld,
      fakeImageConfig({ provider: 'custom', model: 'flux-1-schnell' }),
    )).rejects.toThrow('Custom image provider requires a baseUrl');

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('openai provider: still sends num_inference_steps and response_format', async () => {
    mockSuccessResponseWithBytes('OpenAI hero');

    await expect(generateImage(
      { ...baseDetails, name: 'OpenAI Hero' },
      'character',
      '507f1f77bcf86cd79943c013',
      baseWorld,
      fakeImageConfig(),
    )).resolves.toBeUndefined();

    const body = JSON.parse(mockFetch.mock.calls[0]![1]!.body as string) as Record<string, unknown>;
    expect(body.num_inference_steps).toBe(4);
    expect(body.response_format).toBe('url');
  });

  it('google provider: generates via AI SDK google.image and resolves', async () => {
    const { generateImage: aiGenerateImage } = await import('ai');
    await expect(generateImage(
      { ...baseDetails, name: 'Google Hero' },
      'character',
      '507f1f77bcf86cd79943a033',
      baseWorld,
      fakeImageConfig({ provider: 'google', model: 'gemini-2.5-flash-image', apiKey: 'x' }),
    )).resolves.toBeUndefined();
    expect(aiGenerateImage).toHaveBeenCalled();
    const call = vi.mocked(aiGenerateImage).mock.calls[0]?.[0] as { aspectRatio?: string; prompt?: string };
    expect(call.aspectRatio).toBe('1:1');
    expect(call.prompt).toContain('Google Hero');
  });
});
