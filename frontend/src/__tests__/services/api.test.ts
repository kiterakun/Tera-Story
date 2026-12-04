import { describe, expect, it } from 'vitest';
import { requestNeedsRefresh } from '../../services/api';

describe('requestNeedsRefresh', () => {
  it('treats a plain protected 401 as refreshable', () => {
    expect(requestNeedsRefresh({ url: '/worlds' } as never)).toBe(true);
  });

  it('never refreshes auth endpoints', () => {
    expect(requestNeedsRefresh({ url: '/auth/login' } as never)).toBe(false);
    expect(requestNeedsRefresh({ url: '/auth/refresh' } as never)).toBe(false);
    expect(requestNeedsRefresh({ url: '/auth/me' } as never)).toBe(false);
    expect(requestNeedsRefresh({ url: '/auth/logout' } as never)).toBe(false);
  });

  it('does not refresh a request that already used its retry', () => {
    expect(requestNeedsRefresh({ url: '/worlds', _retry: true } as never)).toBe(false);
    expect(requestNeedsRefresh({ url: '/worlds', _retryRefresh: true } as never)).toBe(false);
  });

  it('returns false when there is no config', () => {
    expect(requestNeedsRefresh(undefined)).toBe(false);
  });
});