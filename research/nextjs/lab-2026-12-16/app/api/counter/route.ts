// Data source for run B: counts and logs every call. ?peek=1 reads without counting.
const g = globalThis as unknown as { __labHits?: number }

export async function GET(request: Request) {
  const peek = new URL(request.url).searchParams.get('peek')
  if (peek) return Response.json({ count: g.__labHits ?? 0, peek: true })
  g.__labHits = (g.__labHits ?? 0) + 1
  const ua = request.headers.get('user-agent') ?? ''
  console.log(`[counter] call #${g.__labHits} from ${ua.includes('Mozilla') ? 'browser' : 'server/other'} (${ua.slice(0, 20)})`)
  return Response.json({ count: g.__labHits, marker: `counter-value-${g.__labHits}` })
}
