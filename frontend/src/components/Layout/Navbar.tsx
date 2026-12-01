/**
 * Navbar — kept as a thin re-export of TopNav.
 *
 * The old Navbar mixed user-level links with context-scoped links driven
 * by `storyStore.currentPlaythrough` (FE-05/FE-06). That navigation is now
 * split into TopNav + WorldContextBar + PlaythroughContextBar. The export
 * stays so existing imports and tests keep working until W5-S03 removes
 * the last reference.
 */

export { TopNav as Navbar } from './TopNav';