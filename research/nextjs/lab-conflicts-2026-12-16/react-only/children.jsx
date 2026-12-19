// Run 2: the child component. This file is NOT passed through the React Compiler, so the render log
// below is plain code and does not affect what the compiler does with the parents.
import { memo } from 'react'

const counts = {}
export function Child({ label }) {
  counts[label] = (counts[label] ?? 0) + 1
  console.log(`[render] Child "${label}" render #${counts[label]}`)
  return <span>{label}</span>
}

// Manual memoization, written by hand.
export const MemoChild = memo(Child)
