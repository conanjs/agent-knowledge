import { hydrateRoot } from 'react-dom/client'
import { App } from './hydration-app.mjs'

const { variant } = window.LAB // 'default' | 'handlers' | 'suppress'
window.addEventListener('error', (e) => console.log(`[window error event] ${e.message}`))
const options =
  variant === 'default'
    ? {}
    : {
        onRecoverableError: (error, info) => console.log(`[onRecoverableError] ${error.message.split('\n')[0]} | cause: ${error.cause ? String(error.cause.message).split('\n')[0] : 'none'}`),
        onUncaughtError: (error) => console.log(`[onUncaughtError] ${error.message.split('\n')[0]}`),
        onCaughtError: (error) => console.log(`[onCaughtError] ${error.message.split('\n')[0]}`),
      }
hydrateRoot(document.getElementById('root'), <App suppress={variant === 'suppress'} />, options)
setTimeout(() => console.log(`[lab] DOM text after hydration: ${document.getElementById('mismatch').textContent}`), 300)
