# Browser tracing — `lib/otel-browser.ts`

Browser-only module. Initializes the OTel tracing pipeline and handles the two problems unique to the browser side: getting spans to the collector, and propagating trace context into Next.js server action calls.

---

## Initialization (runs once at module load)

```
WebTracerProvider
  └── BatchSpanProcessor
        └── ServerBridgeExporter  →  POST /api/spans
```

Registered with `ZoneContextManager`, which uses Zone.js to carry OTel context through async boundaries (Promise chains, setTimeout, etc.).

The entire setup is guarded by `typeof window !== 'undefined'` so the module is safe to import in any environment, even if Next.js evaluates it during SSR.

---

## `ServerBridgeExporter`

The collector (Jaeger, etc.) is not reachable from the browser directly — it speaks gRPC and is not exposed publicly. `ServerBridgeExporter` works around this by serializing spans to JSON and POSTing them to `/api/spans`, which runs server-side and re-exports them to the collector via gRPC.

Spans are serialized as:
```ts
{
  name: string
  traceId: string
  spanId: string
  parentSpanId?: string   // links child spans to their parent
  startTime: number       // ms since epoch
  endTime: number         // ms since epoch
}
```

`hrTimeToMs` converts OTel's `[seconds, nanos]` tuple to milliseconds for serialization.

---

## Server action fetch patch

Next.js server actions are plain function calls on the client — they look like local async functions but Next.js compiles them into `fetch` calls with a `Next-Action` header. There is no way to inject headers directly into a server action call from user code.

The patch replaces `globalThis.fetch` at module load time and intercepts any request that carries a `Next-Action` header. When intercepted, it injects the pending OTel context as a `traceparent` header before forwarding the request.

Both calling conventions are handled:
- `fetch(url, { headers: { 'Next-Action': ... } })` — headers read from `init`
- `fetch(new Request(url, { headers: ... }))` — headers read from the `Request` object

### Why not `context.active()`?

`ZoneContextManager` propagates context through Zone.js zones. However, Next.js's server action stub calls `fetch` outside the zone created by `context.with(ctx, fn)`, so `context.active()` returns the root (empty) context at the point the fetch fires.

The workaround: call `setPendingServerActionContext(ctx)` immediately before invoking the server action. The patch reads from `_pendingServerActionContext` first, then falls back to `context.active()`. The variable is cleared after each interception so it cannot leak into subsequent calls.

---

## Exported API

| Export | Purpose |
|---|---|
| `getTracer()` | Returns the `browser` tracer. Use this to create spans in client components. |
| `flush()` | Forces the `BatchSpanProcessor` to export all buffered spans immediately. Call this after the last span in a user interaction ends, before the component unmounts or the action completes. |
| `setPendingServerActionContext(ctx)` | Stashes an OTel `Context` to be injected as `traceparent` into the next server action fetch. Call this immediately before invoking the server action. |

---

## Known limitations

- **`ZoneContextManager` does not propagate into server action fetches** (see above). It still provides correct propagation for all other async patterns in client components.

## Concurrency

`setPendingServerActionContext` uses a FIFO queue (`_pendingServerActionContexts`) rather than a single slot. Each `shift()` in the fetch patch consumes the oldest pending context, so multiple widgets firing server actions concurrently each get the correct trace context.

This is safe as long as `setPendingServerActionContext` and the server action call are on the same synchronous execution path — no `await` between them. JavaScript's single-threaded event loop guarantees that push order matches fetch-fire order within a synchronous block:

```ts
// Safe — no await between set and call
setPendingServerActionContext(ctx)
const data = await getWidgetData()

// Unsafe — another widget could push before the fetch fires
setPendingServerActionContext(ctx)
await someOtherThing()       // ← gap where another push could land
const data = await getWidgetData()
```
