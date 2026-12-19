// Server Component (no 'use client'): Headless UI Menu and MenuButton from the root entry.
import { Menu, MenuButton } from '@headlessui/react'

export default function Page() {
  return (
    <Menu>
      <MenuButton id="headless-trigger">Headless UI menu</MenuButton>
    </Menu>
  )
}
