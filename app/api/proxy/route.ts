import { SpanStatusCode, trace } from '@opentelemetry/api'

export async function GET() {
  return trace.getTracer('app/api/proxy').startActiveSpan('proxy.fetch', async (span) => {
    try {
      const response = await fetch(process.env.PROXY_URL!, {
        headers: { accept: 'application/json' },
      })
      const data = await response.json()
      span.setAttribute('http.status_code', response.status)
      span.setStatus({ code: SpanStatusCode.OK })
      return Response.json(data, { status: response.status })
    } catch (err) {
      span.recordException(err as Error)
      span.setStatus({ code: SpanStatusCode.ERROR, message: String(err) })
      throw err
    } finally {
      span.end()
    }
  })
}
