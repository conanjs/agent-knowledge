// Run 1, second variant: Transition B suspends (its data takes 1500 ms) inside an already revealed
// <Suspense> boundary; 300 ms later an unrelated Transition A makes a synchronous update (no Suspense).
// Each commit is logged from useLayoutEffect with the time since the click, and a MutationObserver
// logs when the DOM text of #a and #b changes. No StrictMode.
import { Suspense, use, useLayoutEffect, useState, useTransition, version } from 'react'
import { createRoot } from 'react-dom/client'

let clickAt = 0
const since = () => String(Math.round(performance.now() - clickAt)).padStart(5)
const log = (s) => console.log(`[t=${since()} ms] ${s}`)

const cache = new Map()
function getData(key, ms) {
  if (!cache.has(key)) cache.set(key, new Promise((r) => setTimeout(() => r(`${key} loaded`), ms)))
  return cache.get(key)
}

function SlowB({ q }) {
  const value = use(getData(q, q === 'initial' ? 0 : 1500))
  return <p id="b">B: {value}</p>
}

function App() {
  const [isPendingA, startA] = useTransition()
  const [isPendingB, startB] = useTransition()
  const [a, setA] = useState('idle')
  const [q, setQ] = useState('initial')
  useLayoutEffect(() => {
    if (clickAt) log(`commit: a=${a} q=${q} isPendingA=${isPendingA} isPendingB=${isPendingB}`)
  })
  const go = () => {
    clickAt = performance.now()
    log('click: startB(() => setQ("slow")); its data resolves after 1500 ms')
    startB(() => setQ('slow'))
    setTimeout(() => {
      log('A: startA(() => setA("done")), an unrelated update that does not suspend')
      startA(() => setA('done'))
    }, 300)
  }
  return (
    <div>
      <button id="go" onClick={go}>go</button>
      <p id="a">A: {a}</p>
      <Suspense fallback={<p id="b">B: fallback</p>}>
        <SlowB q={q} />
      </Suspense>
    </div>
  )
}

console.log(`[lab] react ${version} (development build)`)
const root = createRoot(document.getElementById('root'))
root.render(<App />)
new MutationObserver(() => {
  if (clickAt) log(`DOM now: "${document.getElementById('a').textContent}" / "${document.getElementById('b').textContent}"`)
}).observe(document.getElementById('root'), { subtree: true, characterData: true, childList: true })
