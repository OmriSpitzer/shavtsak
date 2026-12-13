import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { router } from './router.tsx'
import { RouterProvider } from 'react-router'

import {
  ErrorProvider, LoadProvider, UiProvider,
} from './contexts/index.js'

/**
 * Main entry point for the application
 */
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorProvider>
        <UiProvider>
          <LoadProvider>
            <RouterProvider router={router} />
          </LoadProvider>
        </UiProvider>
    </ErrorProvider>
  </StrictMode>,
)
