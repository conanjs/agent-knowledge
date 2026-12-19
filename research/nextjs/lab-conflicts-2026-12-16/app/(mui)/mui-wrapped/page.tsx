// Control. Server Component file (no 'use client'): Link imported from the 'use client' wrapper module.
import Link from '../../../components/client-link';
import Button from '@mui/material/Button';

export default function Page() {
  return (
    <Button id="nav" component={Link} href="/mui-target" variant="contained">
      Go to target
    </Button>
  );
}
