import { afterEach, describe, expect, it, vi } from 'vitest';
import { createShareToken, fetchSharedSnapshot } from '../../services/shareApi';

const token = 'abcdefghijklmnopqrstuvwxyz012345';

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: () => Promise.resolve(body) } as Response;
}

describe('shareApi v1 contract', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mints a token through the authenticated v1 endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ status: 'success', data: { token, expiresAt: '2099-01-01' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(createShareToken('playthrough-1')).resolves.toEqual({ token, expiresAt: '2099-01-01' });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/v1/playthroughs/playthrough-1/share'), {
      method: 'POST', credentials: 'include', signal: undefined,
    });
  });

  it('reads a public snapshot and encodes the route token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ status: 'success', data: { name: 'Story' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchSharedSnapshot('a/b')).resolves.toEqual({ name: 'Story' });
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/v1/share/token/a%2Fb');
  });

  it('surfaces the v1 nested error message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ status: 'error', error: { message: 'Share link not found or expired' } }, false, 404)));
    await expect(fetchSharedSnapshot(token)).rejects.toThrow('Share link not found or expired');
  });

  it('rejects non-JSON gateway failures with an actionable message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, json: () => Promise.reject(new Error('not json')) }));
    await expect(fetchSharedSnapshot(token)).rejects.toThrow('Failed to load shared story');
  });
});
