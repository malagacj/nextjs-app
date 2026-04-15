// lib/traced-action.ts
import { trace, context, propagation, SpanStatusCode } from '@opentelemetry/api';

const tracer = trace.getTracer('my-app');

export function tracedAction<T>(
  name: string,
  fn: (carrier: Record<string, string>) => Promise<T>
): Promise<T> {
  return tracer.startActiveSpan(`server-action.${name}`, async (span) => {
    try {
      const carrier: Record<string, string> = {};
      propagation.inject(context.active(), carrier);
      const result = await fn(carrier);
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw err;
    } finally {
      span.end();
    }
  });
}
