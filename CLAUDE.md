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

**Next.js 16 App Router** application with React 19, TypeScript (strict), Tailwind CSS v4, and OpenTelemetry distributed tracing.

- `app/` — App Router pages and layouts. `layout.tsx` is the root layout; `page.tsx` is the home route.
- `app/api/proxy/route.ts` — GET endpoint that proxies requests to `PROXY_URL`, wrapped in an OTel span.
- `app/ProxyButton.tsx` — Client component that calls `/api/proxy` and displays the JSON response.
- `app/globals.css` — Global styles; Tailwind is imported here via `@import "tailwindcss"`.
- `instrumentation.ts` — OTel setup; auto-registered by Next.js. Only runs in the Node.js runtime.

**Path alias:** `@/*` maps to the repository root.

**Styling:** Tailwind CSS v4 via PostCSS (`@tailwindcss/postcss`). CSS custom properties handle light/dark theming in `globals.css`.

**Fonts:** Loaded via `next/font/google` (Geist family) in `app/layout.tsx`, injected as CSS variables.

## OpenTelemetry

Uses `@vercel/otel` wrapping `@opentelemetry/exporter-trace-otlp-grpc` (insecure gRPC).

**Required environment variables** (see `.env`):

| Variable | Purpose |
|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | gRPC collector endpoint (e.g. `localhost:4317`) |
| `OTEL_SERVICE_NAME` | Service name in traces |
| `PROXY_URL` | Upstream service the proxy route fetches; trace context is propagated to this URL |

Trace context (W3C Trace Context headers) is injected into outbound fetch calls to `PROXY_URL` for distributed tracing. Manual spans are created in `app/api/proxy/route.ts` using `@opentelemetry/api`.
