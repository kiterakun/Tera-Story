import { afterEach, describe, expect, it, vi } from 'vitest';
import { createShareToken, fetchSharedSnapshot } from '../../services/shareApi';
import { api } from '../../services/api';

vi.mock('../../services/api', () => ({
  api: { request: vi.fn() },
}));

const mockedRequest = vi.mocked(api.request);
const token = 'abcdefghijklmnopqrstuvwxyz012345';

describe('shareApi v1 contract', () => {
  afterEach(() => vi.clearAllMocks());

  it('mints a token through the authenticated v1 endpoint', async () => {
    mockedRequest.mockResolvedValueOnce({
      data: { status: 'success', data: { token, expiresAt: '2099-01-01' } },
    } as never);
    await expect(createShareToken('playthrough-1')).resolves.toEqual({ token, expiresAt: '2099-01-01' });
    expect(mockedRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/v1/playthroughs/playthrough-1/share',
        method: 'POST',
      }),
    );
  });

  it('reads a public snapshot and encodes the route token', async () => {
    mockedRequest.mockResolvedValueOnce({
      data: { status: 'success', data: { name: 'Story' } },
    } as never);
    await expect(fetchSharedSnapshot('a/b')).resolves.toEqual({ name: 'Story' });
    expect(mockedRequest.mock.calls[0]?.[0]?.url).toContain('/v1/share/token/a%2Fb');
  });

  it('surfaces the v1 nested error message', async () => {
    mockedRequest.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 404, data: { status: 'error', error: { message: 'Share link not found or expired' } } },
    });
    await expect(fetchSharedSnapshot(token)).rejects.toThrow('Share link not found or expired');
  });

  it('rejects non-JSON gateway failures with an actionable message', async () => {
    mockedRequest.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 502, data: '<html>bad gateway</html>' },
    });
    await expect(fetchSharedSnapshot(token)).rejects.toThrow('Failed to load shared story');
  });
});