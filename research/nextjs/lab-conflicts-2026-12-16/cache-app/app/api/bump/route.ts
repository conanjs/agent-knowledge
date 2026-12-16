// (d) Route Handler
import { updateTag } from 'next/cache'

export async function POST() {
  try {
    updateTag('stamp')
    console.log(`[lab] (d) route handler: updateTag('stamp') returned without throwing`)
    return Response.json({ result: 'no throw' })
  } catch (e) {
    console.log(`[lab] (d) route handler: updateTag('stamp') threw: ${(e as Error).message}`)
    return Response.json({ result: 'threw', message: (e as Error).message })
  }
}
