import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/plus-jakarta-sans'
import '@/index.css'
import '@/lib/install' // start listening for the install prompt right away
import '@/lib/theme' // keeps light, dark or system theme in step
import '@/lib/offline/sync' // starts sending saved changes as soon as one is queued
import { AuthProvider } from '@/app/AuthProvider'
import App from '@/app/App'
import { restoreQueryCache, startPersisting } from '@/lib/offline/persist'

const queryClient = new QueryClient({
  defaultOptions: {
    // gcTime is long on purpose: recently viewed days stay in memory so they can be saved for offline use
    queries: { staleTime: 30_000, gcTime: 24 * 3600 * 1000, retry: 1, refetchOnWindowFocus: false },
  },
})

function mount() {
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <AuthProvider>
              <App />
            </AuthProvider>
          </BrowserRouter>
        </MotionConfig>
      </QueryClientProvider>
    </StrictMode>,
  )
}

// Put back the last screen's data first, so the app opens with your days even offline. Then draw.
void restoreQueryCache(queryClient).finally(() => {
  startPersisting(queryClient)
  mount()
})
