import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

import {
  ErrorProvider, LoadProvider, UiProvider, UserProvider,
} from './contexts/index.js'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorProvider>
      <UserProvider>
        <UiProvider>
          <LoadProvider>
            <App />
          </LoadProvider>
        </UiProvider>
      </UserProvider>
    </ErrorProvider>
  </StrictMode>,
)
