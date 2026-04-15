'use server'

import { context, propagation } from '@opentelemetry/api'

type ServerActionResponse = {
  status: string
  hola: unknown
}

export async function getServerActionMessage(): Promise<ServerActionResponse> {
  const outgoingHeaders: Record<string, string> = {}
  propagation.inject(context.active(), outgoingHeaders)

  const res = await fetch(`${process.env.PROXY_URL}/`, { headers: outgoingHeaders })
  const hola = await res.json()

  return {
    status: `server action called ${new Date().toISOString()}`,
    hola,
  }
}
