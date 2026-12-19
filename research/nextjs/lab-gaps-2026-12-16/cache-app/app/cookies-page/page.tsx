// Run A3 (control): the same reader wrapped in <Suspense>.
import { Suspense } from 'react'
import { cookies } from 'next/headers'

async function CookieReader() {
  const store = await cookies()
  return <p id="cookie-count">cookies: {store.getAll().length}</p>
}

export default function Page() {
  return (
    <main>
      <h1>With Suspense</h1>
      <Suspense fallback={<p>loading cookies</p>}>
        <CookieReader />
      </Suspense>
    </main>
  )
}
