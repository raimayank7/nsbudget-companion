/* Small stand-ins for built-in functions that older browsers lack (owner 11 Dec 2026: NSBudget for every browser, including
   old Android phones and iPhones: Chrome 90+, Firefox 90+, Safari 14+). Each is added only when the browser does not have it,
   so newer browsers use their own. Loaded before anything else (main.tsx). */
/* eslint-disable no-extend-native */
type Any = Record<string, unknown>;

function at(this: { length: number; [i: number]: unknown }, n: number): unknown {
  let i = Math.trunc(n) || 0;
  if (i < 0) i += this.length;
  return i < 0 || i >= this.length ? undefined : this[i];
}
const define = (o: object, name: string, value: unknown): void => {
  if (!(name in o)) Object.defineProperty(o, name, { value, writable: true, configurable: true, enumerable: false });
};

define(Array.prototype, 'at', at);
define(String.prototype, 'at', function (this: string, n: number) { return at.call(this as unknown as { length: number }, n) as string | undefined; });
const Typed = Object.getPrototypeOf(Int8Array.prototype) as object | null;
if (Typed) define(Typed, 'at', at);

define(Array.prototype, 'findLast', function <T>(this: T[], f: (v: T, i: number, a: T[]) => unknown, me?: unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (f.call(me, this[i]!, i, this)) return this[i];
  return undefined;
});
define(Array.prototype, 'findLastIndex', function <T>(this: T[], f: (v: T, i: number, a: T[]) => unknown, me?: unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (f.call(me, this[i]!, i, this)) return i;
  return -1;
});

define(Object, 'hasOwn', (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k));

define(Promise, 'withResolvers', function <T>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
});

if (typeof AbortSignal !== 'undefined') {
  define(AbortSignal, 'timeout', (ms: number) => {
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
    return c.signal;
  });
}

/* plain data only (what NSBudget copies): objects, arrays, dates, maps, sets, typed arrays; files and pictures are shared, not copied */
if (typeof (globalThis as Any).structuredClone !== 'function') {
  const clone = (v: unknown, seen = new Map<unknown, unknown>()): unknown => {
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) return seen.get(v);
    if (v instanceof Date) return new Date(v.getTime());
    if (v instanceof RegExp) return new RegExp(v.source, v.flags);
    if (ArrayBuffer.isView(v)) return (v as unknown as { slice(): unknown }).slice();
    if (v instanceof ArrayBuffer) return v.slice(0);
    if (typeof Blob !== 'undefined' && v instanceof Blob) return v;
    if (v instanceof Map) { const m = new Map(); seen.set(v, m); v.forEach((x, k) => m.set(clone(k, seen), clone(x, seen))); return m; }
    if (v instanceof Set) { const s = new Set(); seen.set(v, s); v.forEach((x) => s.add(clone(x, seen))); return s; }
    const out: Any | unknown[] = Array.isArray(v) ? [] : {};
    seen.set(v, out);
    for (const k of Object.keys(v)) (out as Any)[k] = clone((v as Any)[k], seen);
    return out;
  };
  (globalThis as Any).structuredClone = (v: unknown) => clone(v);
}

export {};
