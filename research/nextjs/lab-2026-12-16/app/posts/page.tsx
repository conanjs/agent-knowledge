// How-to step 3, exactly as written (queryClient.query + .catch(noop)); no route segment config.
import { dehydrate, HydrationBoundary, QueryClient, noop } from '@tanstack/react-query'
import Posts from './posts'
import { getPosts } from '../get-posts'

export default async function PostsPage() {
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
