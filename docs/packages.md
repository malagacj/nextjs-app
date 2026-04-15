# Package audit

## Dependencies

### `@opentelemetry/api` — **required**
The vendor-neutral OTel API. Used directly in:
- `lib/otel-browser.ts` — `context`, `propagation`, `trace`, `Tracer`
- `lib/otel-server.ts` — `Span`, `SpanStatusCode`, `context`, `isSpanContextValid`, `propagation`, `trace`
- `app/api/spans/route.ts` — `TraceFlags`, `SpanKind`, `SpanStatusCode`
- `app/actions.ts` — `context`, `propagation`
- `app/ServerActionButton.tsx`, `app/HolaButton.tsx`, `app/ProxyButton.tsx`

This is the single shared interface between browser and server code. Never import from the SDK packages directly in application code — always go through this API package.

---

### `@opentelemetry/sdk-trace-web` — **required**
Provides `WebTracerProvider`, the browser-side tracer provider.
Used in: `lib/otel-browser.ts`

---

### `@opentelemetry/sdk-trace-base` — **required**
Provides `BatchSpanProcessor`, `SpanExporter`, and `ReadableSpan`.
- `BatchSpanProcessor` — used in `lib/otel-browser.ts` to buffer spans before export
- `SpanExporter` / `ReadableSpan` — used as types in both `lib/otel-browser.ts` and `instrumentation.ts` to implement `ServerBridgeExporter` and `FilteringExporter`

Note: this is a peer dependency of `sdk-trace-web` but must be listed explicitly because we implement `SpanExporter` directly.

---

### `@opentelemetry/context-zone` — **required**
Provides `ZoneContextManager`, which uses Zone.js to propagate OTel context through async boundaries in the browser.
Used in: `lib/otel-browser.ts`

Note: `ZoneContextManager` doesn't propagate into Next.js server action fetch calls (the fetch fires outside the Zone). The `setPendingServerActionContext()` workaround in `lib/otel-browser.ts` handles this case explicitly.

---

### `zone.js` — **required**
Peer dependency of `@opentelemetry/context-zone`. Must be listed explicitly because `context-zone` declares it as a peer dep rather than a direct dep. Without it the `ZoneContextManager` fails to load.

---

### `@opentelemetry/core` — **required**
Provides `ExportResultCode` and the `ExportResult` type.
- Used in `lib/otel-browser.ts` inside `ServerBridgeExporter.export()`
- Used in `instrumentation.ts` inside `FilteringExporter.export()`

---

### `@vercel/otel` — **required**
Used in two places:
1. `instrumentation.ts` — `registerOTel` bootstraps all Node.js auto-instrumentation (HTTP, fetch, etc.); `OTLPHttpJsonTraceExporter` exports server spans to the collector
2. `app/api/spans/route.ts` — `OTLPHttpJsonTraceExporter` re-exports browser spans received from the client to the same collector

This package wraps the full OpenTelemetry Node.js SDK setup. It is server-only — never imported in browser code.

---

### `next`, `react`, `react-dom` — **required**
The framework. No elaboration needed.

---

## DevDependencies

All standard for a Next.js + TypeScript + Tailwind project. None are OTel-related.

| Package | Purpose |
|---|---|
| `typescript` | Type checking |
| `@types/node`, `@types/react`, `@types/react-dom` | Type definitions |
| `eslint`, `eslint-config-next` | Linting |
| `tailwindcss`, `@tailwindcss/postcss` | CSS framework |

---

## Unused files to clean up

| File | Status |
|---|---|
| `lib/traced-action.ts` | **Unused** — never imported. Earlier experiment for server action tracing, superseded by `lib/otel-server.ts`. Safe to delete. |
