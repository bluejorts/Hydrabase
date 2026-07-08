/**
 * Bun compatibility shim for bencode.
 *
 * Under Bun, bencode.decode returns plain Uint8Array for byte strings (because
 * Uint8Array.prototype.slice returns Uint8Array). Under Node, the same code
 * returns Buffer (because Buffer extends Uint8Array and overrides slice).
 *
 * k-rpc-socket and bittorrent-dht rely on Node Buffer methods:
 *   - Buffer.isBuffer(msg.t)  → false for Uint8Array (silently drops all responses)
 *   - buf.readUInt16BE()      → undefined on Uint8Array (throws in try/catch, swallowed)
 *
 * This shim wraps bencode.decode to deep-coerce all Uint8Array values to Buffer
 * so the downstream DHT/k-rpc stack works unchanged under Bun.
 */

import bencode from 'bencode'

const toBuffer = (val: unknown): unknown => {
  if (val instanceof Uint8Array && !Buffer.isBuffer(val)) {
    return Buffer.from(val.buffer, val.byteOffset, val.byteLength)
  }
  return val
}

const coerce = (obj: unknown): unknown => {
  if (obj === null || obj === undefined) return obj
  const coerced = toBuffer(obj)
  if (coerced !== obj) return coerced
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) obj[i] = coerce(obj[i]) as never
    return obj
  }
  if (typeof obj === 'object') {
    for (const key in obj) {
      if (Object.hasOwn(obj, key)) {
        ;(obj as Record<string, unknown>)[key] = coerce((obj as Record<string, unknown>)[key])
      }
    }
  }
  return obj
}

const originalDecode = bencode.decode
// eslint-disable-next-line @typescript-eslint/no-explicit-any
;(bencode as any).decode = (data: Parameters<typeof originalDecode>[0], start?: number, end?: number, encoding?: string) => {
  const result = originalDecode(data, start, end, encoding)
  return coerce(result)
}
