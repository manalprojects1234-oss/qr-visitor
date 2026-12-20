import { useEffect, useState } from 'react';

/**
 * Delays propagating a rapidly changing value (a search box, typically) so the
 * API is queried once the user pauses rather than on every keystroke.
 */
export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
