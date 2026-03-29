# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
pnpm dev      # Start development server
pnpm build    # Production build
pnpm start    # Start production server
pnpm lint     # Run ESLint
```

No test framework is configured.

## Architecture

**Next.js 16 App Router** application with React 19, TypeScript (strict), and Tailwind CSS v4.

- `app/` — App Router pages and layouts. `layout.tsx` is the root layout; `page.tsx` is the home route.
- `app/globals.css` — Global styles; Tailwind is imported here via `@import "tailwindcss"`.
- `public/` — Static assets.

**Path alias:** `@/*` maps to the repository root.

**Styling:** Tailwind CSS v4 via PostCSS (`@tailwindcss/postcss`). CSS custom properties handle light/dark theming in `globals.css`.

**Fonts:** Loaded via `next/font/google` (Geist family) in `app/layout.tsx`, injected as CSS variables.
