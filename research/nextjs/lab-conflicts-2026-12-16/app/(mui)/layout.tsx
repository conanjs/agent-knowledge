// Root layout for the Material UI pages, as Material UI's Next.js integration page sets it up
// (App Router: AppRouterCacheProvider under <body>; `v16-appRouter` for Next.js v16).
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppRouterCacheProvider>{children}</AppRouterCacheProvider>
      </body>
    </html>
  );
}
