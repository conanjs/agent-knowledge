// Run C: ref callbacks on elements that are then unmounted (no StrictMode).
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'

const refNoCleanup = (node) => {
  console.log(`[refNoCleanup] called with ${node === null ? 'null' : node.tagName + '#' + node.id}`)
}
const refWithCleanup = (node) => {
  console.log(`[refWithCleanup] called with ${node === null ? 'null' : node.tagName + '#' + node.id}`)
  return () => console.log('[refWithCleanup] cleanup function called')
}

let hide
function App() {
  const [show, setShow] = useState(true)
  hide = () => setShow(false)
  return show ? (
    <div>
      <p id="a" ref={refNoCleanup}>no cleanup</p>
      <p id="b" ref={refWithCleanup}>with cleanup</p>
    </div>
  ) : (
    <p id="gone">unmounted</p>
  )
}

const root = createRoot(document.getElementById('root'))
flushSync(() => root.render(<App />))
console.log('[lab] mounted; now unmounting both elements with setState(false)')
flushSync(() => hide())
console.log('[lab] done')
