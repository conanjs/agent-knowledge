// Dynamic route, prefetch with prefetchQuery, client useQuery with staleTime: 0.
import { connection } from 'next/server'
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import Posts from '../posts/posts'
import { getPosts } from '../get-posts'

export default async function PostsStale0Page() {
  await connection()
  const queryClient = new QueryClient()
  await queryClient.prefetchQuery({ queryKey: ['posts'], queryFn: getPosts })
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Posts staleTime={0} />
    </HydrationBoundary>
  )
}
