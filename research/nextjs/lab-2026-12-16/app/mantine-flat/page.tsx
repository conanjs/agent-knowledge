// Mantine how-to, Verify 1: flat names in a Server Component file.
import { Popover, PopoverDropdown, PopoverTarget } from '@mantine/core';

export default function Page() {
  return (
    <Popover>
      <PopoverTarget>
        <button>Trigger-flat</button>
      </PopoverTarget>
      <PopoverDropdown>Dropdown</PopoverDropdown>
    </Popover>
  );
}
