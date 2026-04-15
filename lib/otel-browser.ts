import { WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { ZoneContextManager } from '@opentelemetry/context-zone'
import { BatchSpanProcessor, type SpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace-base'
import { type ExportResult, ExportResultCode } from '@opentelemetry/core'
import { context, propagation, trace, type Tracer } from '@opentelemetry/api'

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
let _pendingServerActionContext: import('@opentelemetry/api').Context | null = null

export function setPendingServerActionContext(ctx: import('@opentelemetry/api').Context): void {
  _pendingServerActionContext = ctx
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
      const ctx = _pendingServerActionContext ?? context.active()
      _pendingServerActionContext = null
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
