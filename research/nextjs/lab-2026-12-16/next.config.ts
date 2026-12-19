import path from 'node:path'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  output: 'standalone',
  // Lab-only: the lab sits inside a repository that has its own pnpm-lock.yaml,
  // so without these two lines Next.js infers the repository root as the workspace root.
  turbopack: { root: path.resolve(__dirname) },
  outputFileTracingRoot: path.resolve(__dirname),
}

export default nextConfig
