'use client'

import { useState } from 'react'
import { context, propagation, trace } from '@opentelemetry/api'
import { getTracer, flush } from '@/lib/otel-browser'

export default function HolaButton() {
  const [result, setResult] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    setResult(null)

    const tracer = getTracer()
    const buttonSpan = tracer.startSpan('hola.button.click')
    const buttonCtx = trace.setSpan(context.active(), buttonSpan)

    try {
      const fetchSpan = tracer.startSpan('hola.client.fetch', {}, buttonCtx)
      const fetchCtx = trace.setSpan(buttonCtx, fetchSpan)
      const headers: Record<string, string> = {}
      propagation.inject(fetchCtx, headers)
      const res = await fetch('/api/hola', { headers })
      const data = await res.json()
      fetchSpan.end()

      setResult(JSON.stringify(data, null, 2))
    } catch (err) {
      setResult(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      buttonSpan.end()
      setLoading(false)
      await flush()
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        onClick={handleClick}
        disabled={loading}
        className="flex h-12 w-full items-center justify-center rounded-full bg-foreground px-5 text-background transition-colors hover:bg-[#383838] dark:hover:bg-[#ccc] disabled:opacity-50 md:w-[158px]"
      >
        {loading ? 'Loading...' : 'Call /hola'}
      </button>
      {result && (
        <pre className="max-w-md overflow-auto rounded-lg bg-black/[.05] p-4 text-sm dark:bg-white/[.06]">
          {result}
        </pre>
      )}
    </div>
  )
}
