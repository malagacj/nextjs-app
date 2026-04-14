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
- `app/api/proxy/route.ts` — GET endpoint that proxies requests to `PROXY_URL`, wrapped in an OTel span. Trace context propagation to `PROXY_URL` is handled automatically by the `instrumentationConfig.fetch.propagateContextUrls` setting in `instrumentation.ts`.
- `app/api/spans/route.ts` — POST endpoint that receives serialized browser spans and re-exports them to the OTLP gRPC collector, bridging client-side traces into the same backend pipeline.
- `app/ProxyButton.tsx` — Client component that creates browser-side OTel spans (via `lib/otel-browser.ts`), injects trace context into the fetch request to `/api/proxy`, and flushes spans via `/api/spans` on completion.
- `lib/otel-browser.ts` — Browser-side OTel setup: initializes a `WebTracerProvider` with `ZoneContextManager` and a `BatchSpanProcessor` backed by `ServerBridgeExporter`, which POSTs spans to `/api/spans`.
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

There are two tracing paths:

1. **Server-side** (`instrumentation.ts` + `app/api/proxy/route.ts`): `@vercel/otel` auto-instruments Node.js. The proxy route creates a manual span and receives trace context from the browser via W3C headers. Context is auto-propagated to `PROXY_URL` via `instrumentationConfig.fetch.propagateContextUrls`.
2. **Browser-side** (`lib/otel-browser.ts` + `app/api/spans/route.ts`): `ProxyButton` creates client spans and injects trace context into the fetch call to `/api/proxy` (linking browser and server traces). On flush, the `ServerBridgeExporter` POSTs serialized spans to `/api/spans`, which re-exports them to the OTLP gRPC collector using the same `OTEL_EXPORTER_OTLP_ENDPOINT`.
