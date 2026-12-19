import { parseTab } from '../../lib/tabs'
export default async function Page({ searchParams }) {
  const { tab } = await searchParams
  return <p>tab: {parseTab(tab)}</p>
}
