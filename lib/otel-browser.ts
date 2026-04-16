import { WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { ZoneContextManager } from '@opentelemetry/context-zone'
import { BatchSpanProcessor, type SpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace-base'
import { type ExportResult, ExportResultCode } from '@opentelemetry/core'
import { type Context, context, propagation, trace, type Tracer, type SpanContext } from '@opentelemetry/api'

class ServerBridgeExporter implements SpanExporter {
  export(spans: ReadableSpan[], resultCallback: (result: ExportResult) => void): void {
    const payload = spans.map((span) => ({
      name: span.name,
      traceId: span.spanContext().traceId,
      spanId: span.spanContext().spanId,
      parentSpanId: span.parentSpanContext?.spanId,
      startTime: hrTimeToMs(span.startTime),
      endTime: hrTimeToMs(span.endTime),
    }))

    fetch('/api/spans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(() => resultCallback({ code: ExportResultCode.SUCCESS }))
      .catch(() => resultCallback({ code: ExportResultCode.FAILED }))
  }

  shutdown(): Promise<void> {
    return Promise.resolve()
  }
}

function hrTimeToMs([seconds, nanos]: [number, number]): number {
  return seconds * 1000 + Math.round(nanos / 1e6)
}

function injectTraceparent(spanCtx: SpanContext, headers: Headers): void {
  headers.set('traceparent', `00-${spanCtx.traceId}-${spanCtx.spanId}-01`)
}

let provider: WebTracerProvider | null = null
const _pendingServerActionContexts: Context[] = []
const _pendingFetchContexts: Context[] = []

export function setPendingServerActionContext(ctx: Context): void {
  _pendingServerActionContexts.push(ctx)
}

export function setPendingFetchContext(ctx: Context): void {
  _pendingFetchContexts.push(ctx)
}

if (typeof window !== 'undefined') {
  provider = new WebTracerProvider({
    spanProcessors: [new BatchSpanProcessor(new ServerBridgeExporter())],
  })
  provider.register({ contextManager: new ZoneContextManager() })

  const originalFetch = globalThis.fetch
  globalThis.fetch = function patchedFetch(input, init) {
    const initHeaders = new Headers(init?.headers)
    const requestHeaders = input instanceof Request ? input.headers : null
    const isServerAction = initHeaders.has('Next-Action') || (requestHeaders?.has('Next-Action') ?? false)

    if (isServerAction) {
      const ctx = _pendingServerActionContexts.shift() ?? context.active()
      const carrier: Record<string, string> = {}
      propagation.inject(ctx, carrier)
      if (input instanceof Request) {
        const newHeaders = new Headers(input.headers)
        for (const [key, value] of Object.entries(carrier)) {
          newHeaders.set(key, value)
        }
        return originalFetch(new Request(input, { headers: newHeaders }), init)
      }
      for (const [key, value] of Object.entries(carrier)) {
        initHeaders.set(key, value)
      }
      return originalFetch(input, { ...init, headers: initHeaders })
    }
    const pendingFetchCtx = _pendingFetchContexts.shift()
    if (pendingFetchCtx) {
      const spanCtx = trace.getSpan(pendingFetchCtx)?.spanContext()
      if (spanCtx) {
        injectTraceparent(spanCtx, initHeaders)
        return originalFetch(input, { ...init, headers: initHeaders })
      }
    }
    return originalFetch(input, init)
  }
}

export function getTracer(): Tracer {
  return trace.getTracer('browser')
}

export async function flush(): Promise<void> {
  await provider?.forceFlush()
}

export async function traceBrowserElement<T>(spanName: string, fn: (ctx: Context) => Promise<T>, parentCtx?: Context, doFlush = true): Promise<T> {
  const parent = parentCtx ?? context.active()
  return getTracer().startActiveSpan(spanName, {}, parent, async (span) => {
    const ctx = context.active()
    try {
      return await fn(ctx)
    } finally {
      span.end()
      if (doFlush) await flush()
    }
  })
}

export async function traceAction<T>(spanName: string, action: () => Promise<T>, parentCtx?: Context, doFlush = true): Promise<T> {
  const parent = parentCtx ?? context.active()
  return getTracer().startActiveSpan(`server.action.${spanName}`, {}, parent, async (span) => {
    setPendingServerActionContext(context.active())
    try {
      return await action()
    } finally {
      span.end()
      if (doFlush) await flush()
    }
  })
}

export async function traceFetch(
  spanName: string,
  input: RequestInfo | URL,
  init?: RequestInit,
  parentCtx?: Context,
  doFlush = true,
): Promise<Response> {
  const parent = parentCtx ?? context.active()
  return getTracer().startActiveSpan(`server.fetch.${spanName}`, {}, parent, async (span) => {
    setPendingFetchContext(context.active())
    try {
      return await fetch(input, init)
    } finally {
      span.end()
      if (doFlush) await flush()
    }
  })
}
