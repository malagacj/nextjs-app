import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-grpc'
import { credentials } from '@grpc/grpc-js'
import { registerOTel } from '@vercel/otel'

export function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    registerOTel({
      serviceName: process.env.OTEL_SERVICE_NAME,
      traceExporter: new OTLPTraceExporter({
        url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
        credentials: credentials.createInsecure(),
      }),
      instrumentationConfig: {
        fetch: {
          propagateContextUrls: [process.env.PROXY_URL!],
        },
      },
    })
  }
}
