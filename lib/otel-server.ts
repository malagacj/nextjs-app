import { type Span, SpanStatusCode, context, propagation, trace } from '@opentelemetry/api'

export async function withServerSpan<T>(
  tracerName: string,
  spanName: string,
  request: Request,
  handler: (span: Span) => Promise<T>,
): Promise<T> {
  const parentCtx = propagation.extract(context.active(), request.headers, {
    get: (headers, key) => headers.get(key) ?? undefined,
    keys: (headers) => [...headers.keys()],
  })

  return trace.getTracer(tracerName).startActiveSpan(spanName, {}, parentCtx, async (span) => {
    try {
      const result = await handler(span)
      span.setStatus({ code: SpanStatusCode.OK })
      return result
    } catch (err) {
      span.recordException(err as Error)
      span.setStatus({ code: SpanStatusCode.ERROR, message: String(err) })
      throw err
    } finally {
      span.end()
    }
  })
}
