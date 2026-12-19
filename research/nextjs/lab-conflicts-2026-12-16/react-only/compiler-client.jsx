// Run 2: mounts the three parents (no StrictMode); the script clicks each parent's button 3 times.
import { version } from 'react'
import { createRoot } from 'react-dom/client'
import { CleanParent, RuleBreakingParent, RuleBreakingParentWithMemo } from './compiler-parents.jsx'

console.log(`[lab] react ${version} (development build)`)
createRoot(document.getElementById('root')).render(
  <>
    <CleanParent />
    <RuleBreakingParent />
    <RuleBreakingParentWithMemo />
  </>
)
