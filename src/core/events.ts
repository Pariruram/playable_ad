import { AD } from "../config";

type Listener = (data: unknown) => void;

const listeners = new Map<string, Set<Listener>>();

export function emit(name: string, data?: unknown): void {
  if (!AD.debug) {
    return;
  }
  for (const listener of listeners.get(name) ?? []) {
    listener(data);
  }
}

export function on(name: string, listener: Listener): () => void {
  const set = listeners.get(name) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(name, set);
  return () => set.delete(listener);
}
