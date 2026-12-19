import { connection } from 'next/server'
import ClientEnv from './client-env'

export default async function EnvPage() {
  await connection() // render at request time
  return (
    <main>
      <p id="server-env">server LAB_SERVER_VALUE={process.env.LAB_SERVER_VALUE ?? 'undefined'}</p>
      <p id="server-public">server NEXT_PUBLIC_LAB={process.env.NEXT_PUBLIC_LAB ?? 'undefined'}</p>
      <ClientEnv />
    </main>
  )
}
