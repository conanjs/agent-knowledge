import { parseTab } from '../../lib/tabs'
export default function Page() {
  return <p>tab: {parseTab('b')}</p>
}
