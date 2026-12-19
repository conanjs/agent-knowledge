// Run D2 control: same as D1 (plain fetch, no 'use cache') but under cacheComponents.
import { Suspense } from 'react'
import { connection } from 'next/server'

async function Upstream() {
  await connection()
  const res = await fetch(process.env.LAB_UPSTREAM ?? 'http://127.0.0.1:34111/')
  const data = (await res.json()) as { hit: number }
  return <p id="upstream">upstream-hit={data.hit}</p>
}

export default function PlainPage() {
  return (
    <Suspense fallback={<p>loading</p>}>
      <Upstream />
    </Suspense>
  )
}
