// Run 1: two Transitions whose async Actions finish at different times (no StrictMode).
// Transition A's Action waits 300 ms, Transition B's waits 1500 ms; both start in the same click.
// Each commit is logged from useLayoutEffect with the time since the click, and a MutationObserver
// logs when the DOM text of #a and #b changes.
import { useLayoutEffect, useState, useTransition, version } from 'react'
import { createRoot } from 'react-dom/client'

let clickAt = 0
const since = () => String(Math.round(performance.now() - clickAt)).padStart(5)
const log = (s) => console.log(`[t=${since()} ms] ${s}`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function App() {
  const [isPendingA, startA] = useTransition()
  const [isPendingB, startB] = useTransition()
  const [a, setA] = useState('idle')
  const [b, setB] = useState('idle')
  useLayoutEffect(() => {
    if (clickAt) log(`commit: a=${a} b=${b} isPendingA=${isPendingA} isPendingB=${isPendingB}`)
  })
  const go = () => {
    clickAt = performance.now()
    log('click: start Transition A (Action awaits 300 ms) and Transition B (Action awaits 1500 ms)')
    startA(async () => {
      await sleep(300)
      log('A: Action resumed after await; calling setA("done") inside startA')
      startA(() => setA('done'))
    })
    startB(async () => {
      await sleep(1500)
      log('B: Action resumed after await; calling setB("done") inside startB')
      startB(() => setB('done'))
    })
  }
  return (
    <div>
      <button id="go" onClick={go}>go</button>
      <p id="a">A: {a}</p>
      <p id="b">B: {b}</p>
    </div>
  )
}

console.log(`[lab] react ${version} (development build)`)
const root = createRoot(document.getElementById('root'))
root.render(<App />)
new MutationObserver(() => {
  if (clickAt) log(`DOM now: "${document.getElementById('a').textContent}" / "${document.getElementById('b').textContent}"`)
}).observe(document.getElementById('root'), { subtree: true, characterData: true, childList: true })
