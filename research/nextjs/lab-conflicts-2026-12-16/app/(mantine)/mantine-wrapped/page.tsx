// Control. Server Component file (no 'use client'): Link imported from the 'use client' wrapper module.
import Link from '../../../components/client-link';
import { Button } from '@mantine/core';

export default function Page() {
  return (
    <Button id="nav" component={Link} href="/mantine-target">
      Go to target
    </Button>
  );
}
