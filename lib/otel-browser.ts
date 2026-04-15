import { WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { ZoneContextManager } from '@opentelemetry/context-zone'
import { BatchSpanProcessor, type SpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace-base'
import { type ExportResult, ExportResultCode } from '@opentelemetry/core'
import { type Context, context, propagation, trace, type Tracer } from '@opentelemetry/api'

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

let provider: WebTracerProvider | null = null
const _pendingServerActionContexts: Context[] = []

export function setPendingServerActionContext(ctx: Context): void {
  _pendingServerActionContexts.push(ctx)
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
    return originalFetch(input, init)
  }
}

export function getTracer(): Tracer {
  return trace.getTracer('browser')
}

export async function flush(): Promise<void> {
  await provider?.forceFlush()
}

export async function traceAction<T>(spanName: string, action: () => Promise<T>): Promise<T> {
  const span = getTracer().startSpan(`server.action.${spanName}`)
  const ctx = trace.setSpan(context.active(), span)
  setPendingServerActionContext(ctx)
  try {
    return await action()
  } finally {
    span.end()
    await flush()
  }
}

export async function traceFetch(
  spanName: string,
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const span = getTracer().startSpan(`server.fetch.${spanName}`)
  const ctx = trace.setSpan(context.active(), span)
  const headers = new Headers(init?.headers)
  propagation.inject(ctx, { set: (_, k, v) => headers.set(k, v), keys: () => [] })
  try {
    return await fetch(input, { ...init, headers })
  } finally {
    span.end()
    await flush()
  }
}
