'use client'
import { startTransition, useState } from 'react'
import { bumpDirect, bumpInTransition } from './actions'

export default function ClientButtons() {
  const [msg, setMsg] = useState('')
  return (
    <div>
      {/* (b) a plain call from an event handler: not a form action, not inside startTransition */}
      <button id="b" onClick={async () => { const r = await bumpDirect(); setMsg(r) }}>b</button>
      {/* (c) the same call inside startTransition */}
      <button id="c" onClick={() => startTransition(async () => {
        const r = await bumpInTransition()
        startTransition(() => setMsg(r))
      })}>c</button>
      <p id="msg">{msg}</p>
    </div>
  )
}
