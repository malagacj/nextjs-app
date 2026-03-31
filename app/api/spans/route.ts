import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-grpc'
import { credentials } from '@grpc/grpc-js'
import { TraceFlags, SpanKind, SpanStatusCode } from '@opentelemetry/api'

const exporter = new OTLPTraceExporter({
  url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
  credentials: credentials.createInsecure(),
})

const browserResource = { attributes: { 'service.name': process.env.OTEL_SERVICE_NAME ?? 'browser' } }
const browserScope = { name: 'browser' }

function msToHrTime(ms: number): [number, number] {
  return [Math.floor(ms / 1000), (ms % 1000) * 1_000_000]
}

type BrowserSpan = {
  name: string
  traceId: string
  spanId: string
  parentSpanId?: string
  startTime: number
  endTime: number
}

export async function POST(request: Request) {
  const spans: BrowserSpan[] = await request.json()

  const readableSpans = spans.map((s) => ({
    name: s.name,
    kind: SpanKind.CLIENT,
    spanContext: () => ({ traceId: s.traceId, spanId: s.spanId, traceFlags: TraceFlags.SAMPLED }),
    parentSpanContext: s.parentSpanId
      ? { traceId: s.traceId, spanId: s.parentSpanId, traceFlags: TraceFlags.SAMPLED }
      : undefined,
    startTime: msToHrTime(s.startTime),
    endTime: msToHrTime(s.endTime),
    status: { code: SpanStatusCode.OK },
    attributes: {},
    links: [],
    events: [],
    duration: msToHrTime(s.endTime - s.startTime),
    ended: true,
    resource: browserResource,
    instrumentationScope: browserScope,
    droppedAttributesCount: 0,
    droppedEventsCount: 0,
    droppedLinksCount: 0,
  }))

  await new Promise<void>((resolve) => {
    exporter.export(readableSpans as any, (result) => {
      if (result.error) console.error('export error:', result.error)
      resolve()
    })
  })

  return Response.json({ ok: true })
}
