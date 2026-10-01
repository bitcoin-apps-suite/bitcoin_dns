import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/** false during the server render and hydration, true once running on the client. */
export function useMounted(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
