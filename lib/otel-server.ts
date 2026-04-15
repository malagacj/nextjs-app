import { type Span, SpanStatusCode, trace } from '@opentelemetry/api'

export async function withSpan<T>(
  tracerName: string,
  spanName: string,
  handler: (span: Span) => Promise<T>,
): Promise<T> {
  return trace.getTracer(tracerName).startActiveSpan(spanName, async (span) => {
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
