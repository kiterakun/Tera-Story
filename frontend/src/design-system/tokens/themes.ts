/**
 * Backwards-compat shim.
 *
 * The theme definitions now live in `./themes/` (one file per theme + a
 * `template.ts` + `README.md`). This file used to hold them inline; it now
 * just re-exports the registry so existing imports of
 * `design-system/tokens/themes` keep working.
 */

export * from './themes/index';