import { computeCorrelations, type CorrelationInput, type CorrelationOutput } from '../lib/correlations'

interface WorkerBridge {
  onmessage: ((e: MessageEvent<CorrelationInput>) => void) | null
  postMessage: (data: CorrelationOutput) => void
}

const worker = self as unknown as WorkerBridge

worker.onmessage = (event: MessageEvent<CorrelationInput>) => {
  const result = computeCorrelations(event.data)
  worker.postMessage(result)
}
