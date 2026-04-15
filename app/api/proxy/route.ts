export async function GET() {
  const response = await fetch(`${process.env.PROXY_URL}/`, {
    headers: { accept: 'application/json' },
  })
  const data = await response.json()
  return Response.json(data, { status: response.status })
}
