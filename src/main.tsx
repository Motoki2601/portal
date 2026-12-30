import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { API } from './useApi'

// Wakes the API, which stops when unused, while the login is still being checked.
fetch(`${API}/health`, { cache: 'no-store', credentials: 'omit' }).catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
