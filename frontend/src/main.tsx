import '@fontsource-variable/geist'
import '@fontsource-variable/jetbrains-mono'
import '@once-ui-system/core/css/styles.css'
import '@once-ui-system/core/css/tokens.css'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
