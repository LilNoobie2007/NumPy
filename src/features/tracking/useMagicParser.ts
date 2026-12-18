import { useEffect, useRef, useState } from 'react'
import { parseMagicInput, type ParseResult } from '@/lib/magicParser'

const EMPTY: ParseResult = { items: [] }

/** Parses Hinglish / English health log text off the main thread in a persistent Web Worker. */
export function useMagicParser(text: string): ParseResult {
  const [result, setResult] = useState<ParseResult>(EMPTY)
  const workerRef = useRef<Worker | null>(null)
  const reqIdRef = useRef(0)

  useEffect(() => {
    if (typeof Worker === 'undefined') return
    const worker = new Worker(new URL('../../workers/magicParser.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; result: ParseResult }>) => {
      if (e.data.id === reqIdRef.current) setResult(e.data.result)
    }
    worker.onerror = () => {
      workerRef.current = null
    }
    workerRef.current = worker

    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [])

  useEffect(() => {
    const trimmed = text.trim()
    if (trimmed.length < 2) {
      reqIdRef.current += 1
      setResult(EMPTY)
      return
    }

    const id = ++reqIdRef.current
    const t = window.setTimeout(() => {
      if (workerRef.current) {
        workerRef.current.postMessage({ id, text: trimmed })
      } else {
        setResult(parseMagicInput(trimmed))
      }
    }, 90)

    return () => window.clearTimeout(t)
  }, [text])

  return result
}