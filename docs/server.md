# Server tracing

Three server-side files work together: `instrumentation.ts` bootstraps the OTel pipeline, `lib/otel-server.ts` provides span wrappers for application code, and `app/api/spans/route.ts` bridges browser spans into the same pipeline.

---

## `instrumentation.ts` — bootstrap

Next.js calls `register()` automatically on startup. The `NEXT_RUNTIME === 'nodejs'` guard prevents it from running in the Edge runtime, which doesn't support the Node.js OTel SDK.

`registerOTel` from `@vercel/otel` handles all auto-instrumentation (HTTP, `fetch`, etc.) and sets up the global tracer provider.

### `FilteringExporter`

Wraps `OTLPHttpJsonTraceExporter` and drops all traces that pass through `/api/spans`. Without this, every browser span flush would generate its own server-side trace, flooding the collector with noise.

**How it works:** When a span with `next.route = '/api/spans'` is seen, its `traceId` is added to `suppressedTraceIds`. All subsequent spans with that `traceId` are dropped, even if they arrive in a later export batch (Next.js emits child spans after the parent).

**Size cap:** `suppressedTraceIds` is capped at 10,000 entries and cleared when the limit is reached. Without this, the set would grow indefinitely in a long-running server.

### Restart required

`instrumentation.ts` is loaded once at startup. Next.js HMR does **not** re-run it. Any change to this file requires a full server restart (`pnpm dev`) to take effect.

### `propagateContextUrls`

Tells `@vercel/otel` which outgoing `fetch` URLs should have `traceparent` injected automatically. Currently set to `PROXY_URL`. For any other external services that need trace propagation, add their URLs to this array.

---

## `lib/otel-server.ts` — span wrappers

Two wrappers with the same shape: extract incoming trace context, create a child span, run the handler, handle errors, end the span.

### `withServerSpan(tracerName, spanName, request, handler)`

For API route handlers. Extracts `traceparent` from the `Request` headers using a custom getter (needed because `Request.headers` is a `Headers` object, not a plain record).

**Span name fallback:** If no valid incoming context is found (e.g. a direct browser request with no traceparent), the span is named `METHOD /pathname` instead of `spanName`. This gives useful names in traces even for non-instrumented callers.

### `withServerActionSpan(tracerName, spanName, carrier, handler)`

For server actions. **Optional** — `@vercel/otel` automatically extracts the browser's `traceparent` for server action requests and sets it as `context.active()`, the same as it does for API routes. `propagation.inject(context.active(), outgoingHeaders)` will produce a correctly linked traceparent without this wrapper.

Use `withServerActionSpan` when you want a **named span** for the server action itself visible in the trace, or explicit error recording on the span.

When used, server actions don't have a `Request` object, so the caller must build the carrier manually from `next/headers`:

```ts
const headersList = await headers()
const carrier: Record<string, string> = {}
headersList.forEach((value, key) => { carrier[key] = value })
```

The W3C propagator only reads `traceparent` and `tracestate` from the carrier, so passing all headers is safe — the extra entries are ignored.

### Outgoing fetch propagation

Inside either wrapper, `context.active()` holds the current span because `startActiveSpan` sets it. To propagate trace context to an outgoing fetch call:

```ts
const outgoingHeaders: Record<string, string> = {}
propagation.inject(context.active(), outgoingHeaders)
const res = await fetch(url, { headers: outgoingHeaders })
```

This creates a parent–child relationship between the current span and the span created by the downstream handler.

---

## `app/api/spans/route.ts` — browser span bridge

Receives serialized browser spans (JSON) and re-exports them to the OTLP collector, stitching browser traces into the same backend pipeline.

The `OTLPHttpJsonTraceExporter` instance is a module-level singleton — created once and reused across requests.

**Why `as any`:** The route constructs `ReadableSpan`-shaped objects manually (only the fields the exporter needs). TypeScript cannot verify these against the full `ReadableSpan` interface, so `as any` is used at the `export()` call. The shape is stable and intentional.

**Precision:** Browser spans go through two conversions: `[seconds, nanos]` → ms in the browser (losing sub-ms precision), then ms → `[seconds, nanos]` again in this route. The round-trip loss is acceptable for browser-side spans.

---

## Environment variables

| Variable | Used in | Purpose |
|---|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `instrumentation.ts`, `app/api/spans/route.ts` | gRPC/HTTP collector endpoint |
| `OTEL_SERVICE_NAME` | `instrumentation.ts`, `app/api/spans/route.ts` | Service name tag on all spans |
| `PROXY_URL` | `instrumentation.ts` | URL that receives auto-propagated `traceparent` on outgoing fetch |
