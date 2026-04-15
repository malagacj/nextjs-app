import { type Span, SpanStatusCode, context, isSpanContextValid, propagation, trace } from '@opentelemetry/api'

export async function withServerActionSpan<T>(
  tracerName: string,
  spanName: string,
  carrier: Record<string, string>,
  handler: (span: Span) => Promise<T>,
): Promise<T> {
  const parentCtx = propagation.extract(context.active(), carrier)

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

  const parentSpan = trace.getSpan(parentCtx)
  const hasIncomingContext = parentSpan != null && isSpanContextValid(parentSpan.spanContext())
  const effectiveSpanName = hasIncomingContext
    ? spanName
    : `${request.method} ${new URL(request.url).pathname}`

  return trace.getTracer(tracerName).startActiveSpan(effectiveSpanName, {}, parentCtx, async (span) => {
    span.setAttribute('debug.request.url', request.url)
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
