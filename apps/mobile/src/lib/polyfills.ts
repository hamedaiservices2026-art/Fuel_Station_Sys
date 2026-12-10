import { randomUUID } from "expo-crypto";

// The shared code (demo backend, outbox, forms) uses crypto.randomUUID and structuredClone, which
// the browser has. React Native's engine may not; these give it the same two functions.
const g = globalThis as unknown as {
  crypto?: { randomUUID?: () => string };
  structuredClone?: (value: unknown) => unknown;
};
g.crypto ??= {};
g.crypto.randomUUID ??= randomUUID;
g.structuredClone ??= clone;

/** A deep copy of plain data: objects, arrays, Dates, Sets and Maps. */
export function clone<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (value instanceof Set) return new Set([...value].map(clone)) as T;
  if (value instanceof Map) return new Map([...value].map(([k, v]) => [clone(k), clone(v)])) as T;
  if (Array.isArray(value)) return value.map(clone) as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = clone(v);
  return out as T;
}
