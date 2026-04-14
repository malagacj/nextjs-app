import { withServerSpan } from '@/lib/otel-server'

export async function GET(request: Request) {
  return withServerSpan('app/api/hola', 'hola.handler', request, async () => {
    return Response.json({ message: 'hola' })
  })
}
