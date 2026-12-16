import type { Abstract, ExistingProvider, Type } from '@nestjs/common';

/**
 * Binds a port (an abstract class an area declares) to the provider that
 * serves it. Nest types `useExisting` as `any`, so a plain provider object
 * accepts any class; this function makes the compiler compare the two shapes.
 */
export function bindPort<T>(port: Abstract<T>, adapter: Type<T>): ExistingProvider<T> {
  return { provide: port, useExisting: adapter };
}
