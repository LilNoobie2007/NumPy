import { parseMagicInput, type ParseResult } from '../lib/magicParser'

interface WorkerRequest {
  id: number
  text: string
}

interface WorkerResponse {
  id: number
  result: ParseResult
}

interface WorkerBridge {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (data: WorkerResponse) => void
}

const worker = self as unknown as WorkerBridge

worker.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, text } = event.data
  const result = parseMagicInput(text)
  worker.postMessage({ id, result })
}