// Run D1: Server Component, plain `await fetch()` with no options, route made dynamic by connection().
import { connection } from 'next/server'

export default async function FetchDefaultPage() {
  await connection()
  const res = await fetch(process.env.LAB_UPSTREAM ?? 'http://127.0.0.1:34111/')
  const data = await res.json()
  return <p id="upstream">upstream-hit={data.hit}</p>
}
