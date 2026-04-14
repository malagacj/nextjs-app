import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-grpc'
import { credentials } from '@grpc/grpc-js'
import { registerOTel } from '@vercel/otel'

// Spans for these routes are suppressed entirely, including child spans that
// do not carry next.route themselves (e.g. NextNodeServer.startResponse).
const SUPPRESSED_ROUTES = new Set(['/api/spans'])

class FilteringExporter implements SpanExporter {
  // Retains trace IDs identified as belonging to suppressed routes so that
  // child spans arriving in the same or a subsequent export batch are also dropped.
  private readonly suppressedTraceIds = new Set<string>()

  constructor(private readonly inner: SpanExporter) {}

  export(spans: ReadableSpan[], resultCallback: (result: ExportResult) => void): void {
    for (const span of spans) {
      if (SUPPRESSED_ROUTES.has(span.attributes['next.route'] as string)) {
        this.suppressedTraceIds.add(span.spanContext().traceId)
      }
    }

    const filtered = spans.filter((s) => !this.suppressedTraceIds.has(s.spanContext().traceId))
    if (filtered.length === 0) {
      resultCallback({ code: ExportResultCode.SUCCESS })
      return
    }
    this.inner.export(filtered, resultCallback)
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown()
  }
}

export function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    registerOTel({
      serviceName: process.env.OTEL_SERVICE_NAME,
      traceExporter: new FilteringExporter(
        new OTLPTraceExporter({
          url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
          credentials: credentials.createInsecure(),
        }),
      ),
      instrumentationConfig: {
        fetch: {
          propagateContextUrls: [process.env.PROXY_URL!],
        },
      },
    })
  }
}
