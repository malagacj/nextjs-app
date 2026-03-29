'use client'

import { useState } from 'react'

export default function ProxyButton() {
  const [result, setResult] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch('/api/proxy')
      const data = await res.json()
      setResult(JSON.stringify(data, null, 2))
    } catch (err) {
      setResult(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        onClick={handleClick}
        disabled={loading}
        className="flex h-12 w-full items-center justify-center rounded-full bg-foreground px-5 text-background transition-colors hover:bg-[#383838] dark:hover:bg-[#ccc] disabled:opacity-50 md:w-[158px]"
      >
        {loading ? 'Loading...' : 'Call Server'}
      </button>
      {result && (
        <pre className="max-w-md overflow-auto rounded-lg bg-black/[.05] p-4 text-sm dark:bg-white/[.06]">
          {result}
        </pre>
      )}
    </div>
  )
}
