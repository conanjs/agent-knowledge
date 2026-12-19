export const dynamic = 'force-dynamic'
export async function GET() {
  return Response.json({
    LAB_SERVER_VALUE: process.env.LAB_SERVER_VALUE ?? null,
    NEXT_PUBLIC_LAB: process.env.NEXT_PUBLIC_LAB ?? null,
  })
}
