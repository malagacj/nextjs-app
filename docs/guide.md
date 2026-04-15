# OpenTelemetry integration guide

## Core files

Three files need to be added to any Next.js project. Set them up once and never touch them again.

```
your-nextjs-app/
├── instrumentation.ts          ← root of project (Next.js picks it up automatically)
├── .env
├── lib/
│   └── otel-browser.ts         ← browser OTel setup
└── app/
    └── api/
        └── spans/
            └── route.ts        ← browser span bridge
```

### `instrumentation.ts`
Configures the server-side OTel pipeline. Next.js loads this automatically at startup.
- Sets the OTLP exporter endpoint
- Filters out `/api/spans` internal noise
- Declares which external API URLs should receive `traceparent` automatically

### `lib/otel-browser.ts`
Sets up the browser-side OTel pipeline.
- Creates the `WebTracerProvider` and exports spans to `/api/spans`
- Patches `fetch` to inject `traceparent` into server action calls
- Exports `getTracer()`, `flush()`, `setPendingServerActionContext()`

### `app/api/spans/route.ts`
Bridge that receives serialized browser spans and forwards them to the OTLP collector. This is what stitches browser and server traces into a single timeline.

### `.env`
```
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318/v1/traces
OTEL_SERVICE_NAME=your-app-name
OTEL_PROPAGATE_URLS=https://your-api.com,https://another-api.com
```

> `OTEL_PROPAGATE_URLS` is a comma-separated list of external API base URLs. Any server-side `fetch` to these URLs will have `traceparent` injected automatically.

---

## After setup: adding traces to a button

Two helpers in `lib/otel-browser.ts` handle all the span and context wiring for you.

### Button that calls a server action

```tsx
'use client'

import { traceAction } from '@/lib/otel-browser'
import { myServerAction } from './actions'

export default function MyButton() {
  async function handleClick() {
    const data = await traceAction('my-feature.action', myServerAction)
    console.log(data)
  }

  return <button onClick={handleClick}>Call action</button>
}
```

### Button that calls an API route directly

```tsx
'use client'

import { traceFetch } from '@/lib/otel-browser'

export default function MyButton() {
  async function handleClick() {
    const res = await traceFetch('my-feature.fetch', '/api/my-route')
    const data = await res.json()
    console.log(data)
  }

  return <button onClick={handleClick}>Call API</button>
}
```

### What the helpers do

| Helper | Use for | Span name in trace viewer |
|---|---|---|
| `traceAction(name, action)` | Server actions | `server.action.<name>` |
| `traceFetch(name, input, init?)` | Direct API fetches | `server.fetch.<name>` |

The prefix is added automatically — just pass the feature name. Both handle span creation, traceparent injection, and flush internally.

---

## Optional: named server-side spans

By default `@vercel/otel` creates anonymous spans for incoming requests. If you want a named span for a specific server-side operation (a slow DB query, a critical computation, etc.), use `withSpan` from `lib/otel-server.ts`:

```ts
// In an API route or server action
import { withSpan } from '@/lib/otel-server'

const result = await withSpan('my-service', 'my-operation', async (span) => {
  span.setAttribute('some.attribute', 'value')
  return await doSomethingExpensive()
})
```

`withSpan` creates a named child span under the current active context, records any errors automatically, and ends the span when the handler resolves. The span will appear in your trace viewer nested under the auto-instrumented request span.

---

### Naming convention for spans

Use dot-separated names that go from broad to specific:

```
feature.actor.action

my-feature.button.click
my-feature.action.invoke
my-feature.client.fetch
```

This makes spans easy to filter and group in your trace viewer.
