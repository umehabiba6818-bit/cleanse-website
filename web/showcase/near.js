/* "near": the visitor is heading for the app showcase (its stage is within about a screen and a half of the screen).
 * Until then the showcase's photos and camera film are not fetched, so on a slow connection the hero film above gets the
 * bandwidth first (2026-12-05, speed). The stage (ApertureStepped) sets it once; the parts that show photos read it. */
import { useSyncExternalStore } from 'react';

let near = false;
const listeners = new Set();
export function markNear() {
  if (near) return;
  near = true;
  listeners.forEach((f) => f());
}
const subscribe = (f) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
export const useNear = () => useSyncExternalStore(subscribe, () => near, () => near);
