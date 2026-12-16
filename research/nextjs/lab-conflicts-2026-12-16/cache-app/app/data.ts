// The tagged 'use cache' data: a stamp that changes only when the cache entry is recomputed.
import { cacheTag } from 'next/cache'

export async function getStamp() {
  'use cache'
  cacheTag('stamp')
  return `${new Date().toISOString()} ${Math.random().toString(36).slice(2, 8)}`
}
