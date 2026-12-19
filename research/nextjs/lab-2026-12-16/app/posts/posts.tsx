// How-to step 4.
'use client'
import { useQuery } from '@tanstack/react-query'
import { getPosts } from '../get-posts'

export default function Posts({ staleTime }: { staleTime?: number }) {
  const { data, status } = useQuery({
    queryKey: ['posts'],
    queryFn: () => getPosts(),
    ...(staleTime === undefined ? {} : { staleTime }),
  })
  return (
    <p id="posts">
      status={status} data={data ? data.marker : 'NO-DATA'}
    </p>
  )
}
