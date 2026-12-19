// Server Component (no 'use client'): a Server Component passed as the asChild child of Dialog.Trigger.
import { Dialog } from 'radix-ui'
import { ServerButton } from './server-button'

export default function Page() {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <ServerButton />
      </Dialog.Trigger>
    </Dialog.Root>
  )
}
