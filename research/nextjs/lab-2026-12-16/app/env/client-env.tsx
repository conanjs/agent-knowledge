'use client'
export default function ClientEnv() {
  return <p id="client-env">client NEXT_PUBLIC_LAB={process.env.NEXT_PUBLIC_LAB ?? 'undefined'}</p>
}
