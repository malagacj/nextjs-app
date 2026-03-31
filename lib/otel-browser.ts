import { WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { ZoneContextManager } from '@opentelemetry/context-zone'
import { BatchSpanProcessor, type SpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace-base'
import { type ExportResult, ExportResultCode } from '@opentelemetry/core'
import { trace, type Tracer } from '@opentelemetry/api'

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

if (typeof window !== 'undefined') {
  provider = new WebTracerProvider({
    spanProcessors: [new BatchSpanProcessor(new ServerBridgeExporter())],
  })
  provider.register({ contextManager: new ZoneContextManager() })
}

export function getTracer(): Tracer {
  return trace.getTracer('browser')
}

export async function flush(): Promise<void> {
  await provider?.forceFlush()
}
