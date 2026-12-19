// The how-to does not show getPosts' body; this is the lab's.
export type CounterData = { count: number; marker: string }

export async function getPosts(): Promise<CounterData> {
  const base = typeof window === 'undefined' ? `http://127.0.0.1:${process.env.PORT ?? 3000}` : ''
  const res = await fetch(`${base}/api/counter`)
  if (!res.ok) throw new Error(`counter responded ${res.status}`)
  return res.json()
}
