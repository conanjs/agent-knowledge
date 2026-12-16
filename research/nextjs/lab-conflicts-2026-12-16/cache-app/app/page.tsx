// Server Component page: shows the cached stamp, holds the (a) form and the (b)/(c) client buttons.
import { getStamp } from './data'
import { bumpFromForm } from './actions'
import ClientButtons from './client-buttons'

export default async function Page() {
  const stamp = await getStamp()
  return (
    <main>
      <p id="stamp">{stamp}</p>
      <form action={bumpFromForm}>
        <button id="a" type="submit">a</button>
      </form>
      <ClientButtons />
    </main>
  )
}
