'use server'

import { headers } from 'next/headers'
import { context, propagation } from '@opentelemetry/api'
import { withServerActionSpan } from '@/lib/otel-server'

type ServerActionResponse = {
  status: string
  trace_id: string
  span_id: string
  hola: unknown
}

export async function getServerActionMessage(): Promise<ServerActionResponse> {
  const headersList = await headers()
  const carrier: Record<string, string> = {}
  headersList.forEach((value, key) => { carrier[key] = value })

  return withServerActionSpan('server-action', 'getServerActionMessage', carrier, async (span) => {
    const { traceId, spanId } = span.spanContext()

    const outgoingHeaders: Record<string, string> = {}
    propagation.inject(context.active(), outgoingHeaders)

    const res = await fetch(`${process.env.PROXY_URL}/`, { headers: outgoingHeaders })
    const hola = await res.json()

    return {
      status: `server action called ${new Date().toISOString()}`,
      trace_id: traceId,
      span_id: spanId,
      hola,
    }
  })
}
