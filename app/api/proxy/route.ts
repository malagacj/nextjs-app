import { withServerSpan } from '@/lib/otel-server'

export async function GET(request: Request) {
  return withServerSpan('app/api/proxy', 'proxy.fetch', request, async (span) => {
    const response = await fetch(`${process.env.PROXY_URL}/`, {
      headers: { accept: 'application/json' },
    })
    const data = await response.json()
    span.setAttribute('http.status_code', response.status)
    return Response.json(data, { status: response.status })
  })
}
