// Run B: text that differs between the server render and the client.
// Plain createElement (no JSX) so Node can import it for renderToString without a build step.
import { createElement as h } from 'react'

export function App({ suppress }) {
  const text = typeof window === 'undefined' ? 'server-text' : 'client-text'
  const props = suppress ? { id: 'mismatch', suppressHydrationWarning: true } : { id: 'mismatch' }
  return h('main', null, h('p', props, text))
}
