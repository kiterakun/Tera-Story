# Plan — Discover / Share / Fork (world + playthrough)

Branch: `feat/discover-share-fork`

## Goal
- Share a **world** and share a **playthrough**. There is no shared-play: another
  player must **fork** a copy to play it.
- A playthrough can be shared **only if its world is shared** (server-enforced)
  to avoid logic errors (a shared playthrough pointing at a private world).
- A **Discover** page to search / list public worlds; clicking a world shows the
  list of its public playthroughs (with Fork).

## Data model
- `World.visibility: 'private' | 'public'` (default `private`),
  `World.shareToken?: string` (unique, sparse). Public ⇒ discoverable + forkable.

## Backend
- `services/forkService.ts`
  - `forkWorld(sourceId, userId)` → copy world + resource/location/org templates +
    special item templates + geography (continents/regions). Returns
    `{ worldId, regionIdMap }`.
  - `forkPlaythrough(sourceId, userId)` → fork the world, then copy the playthrough
    + arcs + chapters + characters + items + special items + locations +
    organizations + relationships, remapping ids (locations: regionId +
    connectedLocations; relationships: character ids; chapters: choices[].travelTo;
    playthrough.currentLocationId).
- `routes/discover.ts`
  - `GET /api/discover/worlds` (public) — search `q`, filter `genre`, paginate.
  - `GET /api/discover/worlds/:id` (public) — world + public playthroughs.
  - `POST /api/discover/worlds/:id/fork` (auth).
  - `POST /api/discover/playthroughs/:id/fork` (auth).
  - Mounted before the broad authenticated `/api` routers.
- `routes/worlds.ts`: `GET/POST/DELETE /:id/share`.
- `v1/share.ts`: playthrough share → 403 if world not public.

## Frontend
- `services/discoverApi.ts`; world-share fns in `shareApi.ts`.
- `/discover` (search + genre chips + grid), `/discover/worlds/:id` (world +
  public playthroughs + Fork).
- WorldDetailPage: share-world toggle + copy link; per-playthrough share (enabled
  only when world public).
- TopNav link + i18n en/vi (`discover` namespace).

## Tests
- backend `__tests__/routes/discover.test.ts`: list/search, world detail, fork
  world, fork playthrough, world share toggle, playthrough-share guard.
- frontend `__tests__/pages/DiscoverPage.test.tsx`.

## Verify
- backend + frontend tsc/lint/test/build clean; update docs test counts.