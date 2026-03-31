import { SpanStatusCode, context, propagation, trace } from '@opentelemetry/api'

export async function GET(request: Request) {
  const parentCtx = propagation.extract(context.active(), request.headers, {
    get: (headers, key) => headers.get(key) ?? undefined,
    keys: (headers) => [...headers.keys()],
  })

  return trace.getTracer('app/api/proxy').startActiveSpan('proxy.fetch', {}, parentCtx, async (span) => {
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
