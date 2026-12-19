// Same as /posts, plus `await connection()` so the route renders per request.
// Client staleTime: the provider default (60 s).
import { connection } from 'next/server'
import { dehydrate, HydrationBoundary, QueryClient, noop } from '@tanstack/react-query'
import Posts from '../posts/posts'
import { getPosts } from '../get-posts'

export default async function PostsDynamicPage() {
  await connection()
  const queryClient = new QueryClient()
  await queryClient
    .query({ queryKey: ['posts'], queryFn: getPosts })
    .catch(noop)
  const state = dehydrate(queryClient)
  return (
    <HydrationBoundary state={state}>
      <Posts />
    </HydrationBoundary>
  )
}
