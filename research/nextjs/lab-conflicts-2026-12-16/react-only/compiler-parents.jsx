// Run 2: the parents. Only this file is passed through babel-plugin-react-compiler.
// None of them uses useMemo, useCallback or memo; the child receives the same constant prop every render.
import { useRef, useState } from 'react'
import { Child, MemoChild } from './children.jsx'

// Follows the Rules of React.
export function CleanParent() {
  const [n, setN] = useState(0)
  return (
    <div>
      <button id="clean" onClick={() => setN(n + 1)}>clean {n}</button>
      <Child label="child of CleanParent" />
    </div>
  )
}

// Breaks a Rule of React: writes ref.current during render.
export function RuleBreakingParent() {
  const [n, setN] = useState(0)
  const renders = useRef(0)
  renders.current = renders.current + 1
  return (
    <div>
      <button id="breaking" onClick={() => setN(n + 1)}>breaking {n}</button>
      <Child label="child of RuleBreakingParent" />
    </div>
  )
}

// The same rule break, with the child wrapped in memo by hand (children.jsx).
export function RuleBreakingParentWithMemo() {
  const [n, setN] = useState(0)
  const renders = useRef(0)
  renders.current = renders.current + 1
  return (
    <div>
      <button id="breaking-memo" onClick={() => setN(n + 1)}>breaking-memo {n}</button>
      <MemoChild label="memo child of RuleBreakingParentWithMemo" />
    </div>
  )
}
