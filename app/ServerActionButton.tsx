'use client'

import { useState } from 'react'
import { context, trace } from '@opentelemetry/api'
import { getTracer, flush, setPendingServerActionContext } from '@/lib/otel-browser'
import { getServerActionMessage } from './actions'

export default function ServerActionButton() {
  const [result, setResult] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    setResult(null)

    const tracer = getTracer()
    const buttonSpan = tracer.startSpan('server-action.button.click')
    const buttonCtx = trace.setSpan(context.active(), buttonSpan)

    try {
      const actionSpan = tracer.startSpan('server-action.invoke', {}, buttonCtx)
      const actionCtx = trace.setSpan(buttonCtx, actionSpan)

      setPendingServerActionContext(actionCtx)
      const data = await getServerActionMessage()
      actionSpan.end()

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
        {loading ? 'Loading...' : 'Server Action'}
      </button>
      {result && (
        <pre className="max-w-md overflow-auto rounded-lg bg-black/[.05] p-4 text-sm dark:bg-white/[.06]">
          {result}
        </pre>
      )}
    </div>
  )
}
