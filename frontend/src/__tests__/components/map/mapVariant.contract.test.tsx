import { describe, expect, it } from 'vitest';
import enMap from '../../../i18n/en/map';
import viMap from '../../../i18n/vi/map';
import {
  MAP_VARIANT_WORLD,
  MAP_VARIANT_PLAYTHROUGH,
  resolveMapVariant,
} from '../../../components/map/mapVariant.contract';

/**
 * W4-S01 acceptance — the two map surfaces stay separate.
 *
 * These tests guard the contract, not the rendering: the routes differ in
 * their data (world = regions/templates, playthrough = discovered locations
 * + travel), so collapsing them into one view is the failure mode this file
 * exists to catch.
 */
describe('map variant contract', () => {
  it('resolves /worlds/:worldId/map to the world surface', () => {
    expect(resolveMapVariant({ worldId: 'w1' })).toBe(MAP_VARIANT_WORLD);
  });

  it('resolves /playthroughs/:playthroughId/map to the playthrough surface', () => {
    expect(resolveMapVariant({ playthroughId: 'p1' })).toBe(MAP_VARIANT_PLAYTHROUGH);
  });

  it('returns null when neither id is present (missing context)', () => {
    expect(resolveMapVariant({})).toBeNull();
  });

  it('never reports the world surface as a playthrough surface', () => {
    // A URL can only carry one segment, but the resolver must not silently
    // fall back to the other variant, or a world template would render with
    // a "current location" the backend cannot supply.
    expect(resolveMapVariant({ worldId: 'w1' })).not.toBe(MAP_VARIANT_PLAYTHROUGH);
  });

  it('labels are distinct strings for each surface in both languages', () => {
    // Same source of truth the UI consumes for breadcrumb + H1.
    expect(enMap.map.worldMapLabel).not.toBe(enMap.map.playthroughMapLabel);
    expect(enMap.map.worldMapLabel.length).toBeGreaterThan(0);
    expect(enMap.map.playthroughMapLabel.length).toBeGreaterThan(0);
    expect(viMap.map.worldMapLabel).not.toBe(viMap.map.playthroughMapLabel);
  });
});