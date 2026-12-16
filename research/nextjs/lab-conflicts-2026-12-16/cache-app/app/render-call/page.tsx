// (e) Server Component render, at request time (after connection(), inside <Suspense>).
import { Suspense } from 'react'
import { connection } from 'next/server'
import { updateTag } from 'next/cache'

async function CallInRender() {
  await connection()
  let result: string
  try {
    updateTag('stamp')
    result = 'no throw'
  } catch (e) {
    result = `threw: ${(e as Error).message}`
  }
  console.log(`[lab] (e) server component render: updateTag('stamp') ${result}`)
  return <p id="render-result">{result}</p>
}

export default function Page() {
  return (
    <Suspense fallback={<p>loading</p>}>
      <CallInRender />
    </Suspense>
  )
}
