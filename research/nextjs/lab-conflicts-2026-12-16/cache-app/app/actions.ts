'use server'
// Server Functions for cases (a), (b) and (c). Each calls updateTag('stamp') and reports whether it threw.
import { updateTag } from 'next/cache'

function callUpdateTag(label: string) {
  try {
    updateTag('stamp')
    console.log(`[lab] ${label}: updateTag('stamp') returned without throwing`)
    return `${label}: no throw`
  } catch (e) {
    console.log(`[lab] ${label}: updateTag('stamp') threw: ${(e as Error).message}`)
    return `${label}: threw: ${(e as Error).message}`
  }
}

// (a) bound to <form action> in a Server Component
export async function bumpFromForm() {
  callUpdateTag('(a) form action')
}

// (b) called directly from a client onClick handler
export async function bumpDirect() {
  return callUpdateTag('(b) direct call from onClick')
}

// (c) called from a client onClick handler inside startTransition
export async function bumpInTransition() {
  return callUpdateTag('(c) call inside startTransition')
}
