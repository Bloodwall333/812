import { useEffect } from 'react';
import { installHeal } from '../lib/heal';

/**
 * Mount once near the root (next to <ErrorCenter />) if calling installHeal() at module level is not
 * convenient: it installs the self-healing layer (idempotent) and renders nothing.
 */
export function Heal() {
  useEffect(() => { installHeal(); }, []);
  return null;
}
