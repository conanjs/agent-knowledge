import { connection } from 'next/server'

export async function generateMetadata() {
  await new Promise((resolve) => setTimeout(resolve, 500))
  return { title: 'Lab slow' }
}

export default async function Page() {
  await connection() // render per request, so the 500 ms wait happens on each fetch
  return <p id="e-slow">Slow metadata page</p>
}
