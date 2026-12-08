# Tera-Story — Frontend

React 19 + TypeScript + Vite SPA for the Tera-Story AI storytelling platform.

## Stack
- **React 19** + **TypeScript** (strict)
- **Vite** (dev server + build)
- **Tailwind CSS v4** with a semantic design-token system (4 themes: `mist`, `dusk`, `library`, `moon`)
- **Zustand** for state (auth/settings persisted)
- **React Router v7**
- **Lucide React** icons, **Sonner** toasts, **Axios** HTTP (bản đồ là cây text tự render, không dùng thư viện vẽ)

## Scripts
```bash
npm run dev      # Vite dev server (proxies /api → http://localhost:3001)
npm run build    # Production build
npm run preview  # Preview the build
npm run lint     # ESLint
npm test         # Vitest (880 tests)
```

## Project layout
```
src/
├── components/     # UI (Layout, game, story-reader, world-create, social, daily, ...)
├── design-system/  # Tokens, themes, accessible primitives (Modal, Button, Card, ...)
├── hooks/          # Custom hooks (useChapterGeneration, useWhispers, useProgression, ...)
├── i18n/           # Typed translations (en/, vi/)
├── pages/          # Lazy-loaded route pages
├── services/       # Axios API clients
├── stores/         # Zustand stores
├── types/          # TypeScript interfaces
└── utils/          # themeBridge, url helpers
```

## Conventions
- **No hardcoded colors** — use semantic token classes (`text-success`, `bg-danger-soft`, …). Canvas/SVG may use `var(--token)`.
- **i18n** — all user-facing text via `t.*` keys (EN + VI must match shape).
- **Modals** — always pass a `title` prop to the shared `Modal`.
- **Code splitting** — pages are `React.lazy()` + `<Suspense>`.
- **Theme is local-first** — `uiStore` is the source of truth; `utils/themeBridge.ts` maps to the frozen backend enum.

See the root `README.md` and `AGENTS.md` for full setup and architecture.