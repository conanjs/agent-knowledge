// Server Component (no 'use client'): Base UI Dialog from its documented subpath entry.
import { Dialog } from '@base-ui/react/dialog'

export default function Page() {
  return (
    <Dialog.Root>
      <Dialog.Trigger id="baseui-trigger">Open Base UI dialog</Dialog.Trigger>
    </Dialog.Root>
  )
}
