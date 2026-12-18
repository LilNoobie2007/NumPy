import { useEffect, useState } from 'react'
import { computeCorrelations, type CorrelationInput, type CorrelationOutput } from '@/lib/correlations'

const EMPTY: CorrelationOutput = { insights: [], daysLogged: 0, minSamples: 14 }

/** Runs on-device correlation analysis off the main thread in a Web Worker. */
export function useCorrelations(input: CorrelationInput | null): CorrelationOutput {
  const [output, setOutput] = useState<CorrelationOutput>(EMPTY)

  useEffect(() => {
    if (!input || input.rows.length === 0) {
      setOutput(EMPTY)
      return
    }

    if (typeof Worker === 'undefined') {
      setOutput(computeCorrelations(input))
      return
    }

    let cancelled = false
    const worker = new Worker(new URL('../../workers/correlation.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<CorrelationOutput>) => {
      if (!cancelled) setOutput(e.data)
    }
    worker.onerror = () => {
      if (!cancelled) setOutput(computeCorrelations(input))
    }
    worker.postMessage(input)

    return () => {
      cancelled = true
      worker.terminate()
    }
  }, [input])

  return output
}