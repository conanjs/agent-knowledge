// Server Component (no 'use client'): Radix Dialog from the radix-ui root entry.
import { Dialog } from 'radix-ui'

export default function Page() {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button id="radix-trigger">Open Radix dialog</button>
      </Dialog.Trigger>
    </Dialog.Root>
  )
}
