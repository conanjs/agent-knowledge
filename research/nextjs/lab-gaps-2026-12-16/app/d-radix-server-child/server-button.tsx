// A Server Component (no 'use client'): async, so it can only run on the server.
export async function ServerButton() {
  const rendered = 'server-rendered'
  return <button id="radix-server-child" data-from={rendered}>Open (Server Component child)</button>
}
