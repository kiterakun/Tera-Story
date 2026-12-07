<div align="center">

# 🌌 Tera-Story

**An AI-powered interactive storytelling platform**

Create worlds, shape characters, and embark on dynamically generated adventures with branching narratives — in English or Vietnamese.

<p>
  <img alt="Node" src="https://img.shields.io/badge/Node.js-22.x-339933?logo=node.js&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/License-ISC-blue" />
</p>

</div>

---

## 📑 Table of Contents

1. [Overview](#-overview)
2. [Key Features](#-key-features)
3. [Architecture](#-architecture)
4. [Tech Stack](#-tech-stack)
5. [Project Structure](#-project-structure)
6. [Getting Started](#-getting-started)
7. [Environment Variables](#-environment-variables)
8. [AI Providers](#-ai-providers)
9. [API Reference](#-api-reference)
10. [Scripts](#-scripts)
11. [Testing & Quality](#-testing--quality)
12. [CI/CD](#-cicd)
13. [Security](#-security)
14. [Contributing](#-contributing)
15. [License](#-license)

---

## 🧭 Overview

Tera-Story is a full-stack platform where readers become co-authors. A suite of AI agents — **writer**, **context**, **support**, **image**, and **map** — collaborate to turn a simple premise and a sequence of choices into a living, illustrated story.

The experience is structured around a **playthrough**: a single journey through a world, tracked with RPG-style stats, inventory, relationships, factions, and consequences that ripple across chapters.

---

## ✨ Key Features

| Area | Highlights |
|------|------------|
| 🌍 **World Building** | Multi-tier geography (`World.mapScale`: multiverse/world/planet/super-continent), custom resource templates, `displayFormat` stat rendering (built-in template catalogue temporarily empty — endpoints/UI ready for new templates) |
| 👤 **Characters** | Extended profiles (background, personality, goals, appearance), dynamic stats (number / text / progress / enum / pool / object) |
| 📖 **AI Storytelling** | Two-pass writer agent (prose → game-state tools), resumable generation state machine, auto-retry with backoff, seamless arc-to-arc continuity |
| 🧠 **Context Budget** | Real `usage.inputTokens` tracking, per-model context window (auto-detected or manual), full-arc reading, no-retry overflow guard |
| 🎨 **AI Imagery** | In-memory job queue, Cloudinary persistence in production, per-entity generation |
| 🗺️ **World Map** | Multi-tier MapNode tree editor (AI draft + manual customizer), read-only in-play map journal (undiscovered places stay hidden), tier-aware Dijkstra travel with portal edges, live SSE travel updates |
| ⏳ **Echoes** | Delayed consequences planted by key choices that resurface — and resolve in-story — chapters later |
| 🗣️ **Whispers** | AI world rumors / letters / news with a 7-day cache |
| 🎯 **Progression** | XP curve (levels up to 100), level-up modals |
| 🏆 **Achievements** | 40 achievements across 6 categories |
| 🃏 **Gallery & Chronicle** | Collectible story cards, auto-generated playthrough recaps, shareable |
| 📅 **Daily Engagement** | Login streaks, daily quests, 7-day rewards, streak freezes |
| 🕸️ **Fate Threads** | Branch visualization with "what if" peeks into untaken paths |
| 👥 **Social** | Friends, blocking, privacy controls, friends/global leaderboards |
| 🌐 **i18n** | Full English + Vietnamese, typed per namespace |
| 🎨 **Theming** | 4 themes (`mist`, `dusk`, `library`, `moon`), 37 semantic tokens each (incl. arcane/nature/ember/frost context hues) |
| 🔤 **Typography** | User-customizable reading face (Newsreader / Lora / Georgia / System), local-first, correct Vietnamese diacritics |

---

## 🏗️ Architecture

```text
┌──────────────┐      HTTP / SSE      ┌──────────────┐      Mongoose      ┌───────────┐
│  React SPA   │ ───────────────────▶ │  Express API │ ─────────────────▶ │  MongoDB  │
│  (Vite)      │ ◀─────────────────── │  (Node 22)   │ ◀───────────────── │           │
└──────────────┘                      └──────┬───────┘                    └───────────┘
                                             │
                                             ▼
                              ┌──────────────────────────────┐
                              │        AI Agent Layer         │
                              │  writer · context · support   │
                              │  image · map                  │
                              │  (Vercel AI SDK, 19 tools)    │
                              └──────────────────────────────┘
```

- **Backend** exposes a REST API plus Server-Sent Events for real-time updates (chapter streaming, entity changes, combat, achievements).
- **Frontend** is a lazy-loaded SPA with a semantic design-token system and a local-first theme store.
- **Generation** is driven by a durable `ChapterGenerationState` machine (`context → writing → tools → post_effects → travel → complete`) that can pause, retry, and resume idempotently.

---

## 🧰 Tech Stack

**Frontend**
- React 19 · TypeScript (strict) · Vite
- Tailwind CSS v4 (semantic tokens, 4 themes)
- Zustand (persisted auth/settings) · React Router v7
- Lucide React · Sonner · Axios

**Backend**
- Node.js 22 · TypeScript (strict) · Express 5
- MongoDB · Mongoose 9
- Vercel AI SDK (`@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`)
- JWT (httpOnly cookies) · bcryptjs · Zod · Sentry (optional)

---

## 📁 Project Structure

```text
Tera-Story/
├── backend/
│   └── src/
│       ├── agents/         # AI agents + prompts/ (XML/MD templates)
│       ├── config/         # Env + DB config
│       ├── jobs/           # Scheduled jobs (daily reset)
│       ├── middleware/     # Auth, error, validation, rate limit, requestId
│       ├── models/         # 28 Mongoose models
│       ├── providers/      # LLM provider registry (image providers split out separately)
│       ├── routes/         # 32 route modules
│       ├── services/       # Business logic (story/, combat, progression, ...)
│       ├── tools/          # 19 Vercel AI SDK game tools
│       ├── types/          # Shared types
│       ├── utils/          # ownership, logger, jsonExtractor, AppError
│       ├── v1/             # Versioned API (share tokens, response envelope)
│       └── index.ts        # Bootstrap
│
├── frontend/
│   └── src/
│       ├── components/     # UI (Layout, game, story-reader, world-create, ...)
│       ├── design-system/  # Tokens, themes, accessible primitives
│       ├── hooks/          # Custom hooks
│       ├── i18n/           # Typed translations (en/, vi/)
│       ├── pages/          # Lazy-loaded routes
│       ├── services/       # Axios clients
│       ├── stores/         # Zustand stores
│       ├── types/          # Interfaces
│       └── utils/          # themeBridge, url
│
├── .github/workflows/      # CI (lint + test + build)
├── AGENTS.md               # Engineering knowledge base
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js 22.x** (matches CI)
- **MongoDB** (local or Atlas)
- An API key for at least one AI provider (entered per-user in **Settings** after registration)
- (Production) a **Cloudinary** account for image storage

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # configure MongoDB, JWT, encryption, AI keys
npm run dev                 # http://localhost:3001
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env        # set VITE_API_URL to your backend
npm run dev                 # http://localhost:5173 (proxies /api → :3001)
```

Open **http://localhost:5173**, register an account, and create your first world.

---

## 🔐 Environment Variables

### Backend — `backend/.env`

```env
# Server
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

# Database
MONGODB_URI=mongodb://localhost:27017/tera-story

# Security (min 32 chars each)
JWT_SECRET=change-me-to-a-random-string-of-at-least-32-characters
JWT_EXPIRES_IN=15m
ENCRYPTION_KEY=change-me-to-a-random-string-of-at-least-32-characters

# Image persistence (required in production)
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# Optional
SENTRY_DSN=
LOG_LEVEL=info
```

### Frontend — `frontend/.env`

```env
VITE_API_URL=http://localhost:3001/api
VITE_SENTRY_DSN=
```

---

## 🤖 AI Providers

AI provider keys are **per-user**, not server environment variables. Each user configures their provider, model, base URL, and API key in the app's **Settings** page; keys are encrypted with `ENCRYPTION_KEY` and stored in `UserSettings.aiSettings` (context / writer / support / image agents). The backend resolves the right model per request via `providers/registry.ts`.

| Provider | Notes |
|----------|-------|
| OpenAI | Default; broad model support |
| Anthropic | Claude models |
| Google | Gemini models (text + image generation) |
| Custom | Any OpenAI-compatible endpoint (requires a base URL) |
| NVIDIA | Image generation only (text models run via the LLM providers above / custom endpoints) |

LLM agents (context / writer / support) additionally accept per-agent **reasoning** settings in Settings — reasoning effort plus an optional explicit thinking budget — mapped to each provider's native options by `providers/registry.ts`. The image agent only accepts OpenAI / Google / NVIDIA / Custom (any OpenAI-compatible image endpoint exposing `POST /images/generations`; requires a base URL).

> **Context window** — in **Settings → AI**, each agent has a **Check Model** button that pings the model and auto-detects its context window (Gemini / OpenRouter expose it; OpenAI / Anthropic require manual entry). The context agent reads the **whole current arc** and sizes it from the real `usage.inputTokens`. When the budget reaches `0.7 × contextWindow` the reader shows a summarize-arc hint; if a chapter would overflow, generation **pauses without retry** and asks the reader to summarize the arc or switch to a larger-context model. The first chapter of a new arc bridges in the previous arc's final chapter for a seamless continuation. Each chapter's deterministic snapshot is persisted on its generation state, so a resumed generation reuses the exact world state its outline was derived from.

---

## 🗄️ Database Maintenance

A dependency-free migration runner and an idempotent demo seed ship with the backend:

```bash
cd backend
npm run migrate            # apply pending migrations in src/migrations/
npm run seed               # seed demo data (achievements, cards, friends) — blocked on production unless --force
```

- **Migrations** (`backend/src/migrations/`) run in filename order and are recorded so re-runs are no-ops.
- **World templates** (`backend/src/seed/worldTemplates/`) — infrastructure kept (gallery, detail, **Create from template** endpoints/UI) but the built-in catalogue is temporarily empty; new templates are added as one file per template conforming to `WorldTemplateData` (incl. required `mapScale`).
- **Demo seed** (`backend/src/seed/demo/`) uses fixed ObjectIds and is idempotent; it refuses to run when `NODE_ENV=production` unless `--force` is passed.

---

## 🔌 API Reference

Base URL: `/api`. Authenticated routes require the JWT httpOnly cookie.

| Resource | Endpoint | Description |
|----------|----------|-------------|
| **Auth** | `POST /api/auth/register` | Register |
| | `POST /api/auth/login` | Login (sets cookies) |
| | `GET /api/auth/me` | Current profile |
| **Worlds** | `GET/POST /api/worlds` | List / create |
| | `GET /api/worlds/:id` | Details |
| **Story** | `GET /api/story/:id/state` | Reader state |
| | `POST /api/story/generate-stream` | Generate chapter (SSE) |
| | `POST /api/story/resume` | Resume paused generation |
| | `POST /api/story/summarize-arc` | Summarize & start new arc |
| **Combat** | `GET /api/playthroughs/:id/combat` | Active combat |
| | `POST /api/combat/:id/action` | Resolve round |
| **Progression** | `GET /api/user/progress` | XP / level / stats |
| **Daily** | `GET /api/daily/status` | Streaks & quests |
| | `POST /api/daily/claim` | Claim daily reward |
| **Social** | `GET/POST /api/friends` | Friends & requests |
| | `GET /api/leaderboard/:type` | `scenes`/`achievements`/`streak`/`cards` (`scope`, `period`) |
| **Settings** | `GET/PUT /api/settings` | App + AI config |
| | `POST /api/settings/check-model` | Ping a model + resolve its context window |
| **Events** | `GET /api/events/:playthroughId` | SSE stream |
| **Sharing** | `POST /api/v1/playthroughs/:id/share` | Mint share token |
| | `GET /api/v1/share/token/:token` | Read shared snapshot |

> Partial listing. See `backend/src/routes/` for the full surface (32 modules).

---

## 📜 Scripts

**Backend**

| Command | Description |
|---------|-------------|
| `npm run dev` | Dev server (hot reload) |
| `npm run build` | Compile TS + copy prompt assets |
| `npm start` | Run compiled build |
| `npm run lint` | ESLint |
| `npm test` | Vitest |
| `npm run migrate` | Apply pending DB migrations |
| `npm run seed` | Seed idempotent demo data |

**Frontend**

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server |
| `npm run build` | Production build |
| `npm run preview` | Preview build |
| `npm run lint` | ESLint |
| `npm test` | Vitest |

---

## 🧪 Testing & Quality

| Package | Tests | Tooling |
|---------|-------|---------|
| Backend | **781** (70 files) | Vitest + MongoDB Memory Server |
| Frontend | **864** (108 files) | Vitest + Testing Library |

Both packages are **TypeScript strict**, **ESLint clean**, and the frontend **production build** succeeds.

```bash
# Backend
cd backend && npm run lint && npm test && npm run build

# Frontend
cd frontend && npm run lint && npm test && npm run build
```

---

## 🔄 CI/CD

A GitHub Actions workflow (`.github/workflows/ci.yml`) runs on every push / PR to `master`:

1. `npm ci`
2. `npm run lint`
3. `npm test`
4. `npm run build`

for **both** `backend/` and `frontend/` on Node 22 (two parallel jobs).

---

## 🔒 Security

- **JWT in httpOnly cookies** with `sameSite` protection in production.
- **Ownership enforcement** on every playthrough-scoped resource (items, special items, relationships, chapters, arcs, organizations, combat, whispers, echoes) via a shared `verifyPlaythroughOwnership` guard.
- **Server-side progression** — XP / quests / achievements derive the user from the JWT; clients cannot self-grant XP (the legacy `/api/user/xp` route is disabled in production).
- **SSE authorization** — streams verify the JWT and playthrough ownership before subscribing.
- **Rate limiting** on auth, general API, and story-generation routes.
- **LLM output sanitization** — non-ObjectId slugs are dropped before persisting to prevent `CastError`.
- **Idempotency** — atomic combat XP flag, conditional achievement unlock, mark-before-do chapter effects.

---

## 🤝 Contributing

1. Create a branch off `master` (e.g. `fix/…`, `feat/…`).
2. Keep changes scoped and follow the conventions in `AGENTS.md`.
3. Ensure `npm run lint`, `npm test`, and `npm run build` pass in the affected package(s).
4. Open a pull request against `master`.

See `AGENTS.md` (root) for the full engineering knowledge base: architecture, core systems, conventions, and anti-patterns.

---

## 📄 License

Released under the **ISC License**.