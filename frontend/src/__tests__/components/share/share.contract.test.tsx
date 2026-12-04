import { describe, expect, it } from 'vitest';
import { isShareToken, shareUrlFor } from '../../../components/share/share.contract';

describe('share token contract', () => {
  it('accepts v1 base64url tokens and rejects legacy identifiers', () => {
    expect(isShareToken('abcdefghijklmnopqrstuvwxyz012345')).toBe(true);
    expect(isShareToken('tok-123')).toBe(false);
    expect(isShareToken('550e8400-e29b-41d4-a716-446655440000')).toBe(false);
    expect(isShareToken(undefined)).toBe(false);
  });

  it('builds only the public /share/:token route', () => {
    expect(shareUrlFor('abcdefghijklmnopqrstuvwxyz012345', 'https://tera.test')).toBe(
      'https://tera.test/share/abcdefghijklmnopqrstuvwxyz012345',
    );
  });
});
