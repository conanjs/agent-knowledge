// Run D2: fetch inside a function marked 'use cache'; the route is otherwise dynamic (connection()).
import { Suspense } from 'react'
import { connection } from 'next/server'

async function getUpstream() {
  'use cache'
  const res = await fetch(process.env.LAB_UPSTREAM ?? 'http://127.0.0.1:34111/')
  return (await res.json()) as { hit: number }
}

async function Upstream() {
  await connection()
  const data = await getUpstream()
  return <p id="upstream">upstream-hit={data.hit}</p>
}

export default function CachedPage() {
  return (
    <Suspense fallback={<p>loading</p>}>
      <Upstream />
    </Suspense>
  )
}
