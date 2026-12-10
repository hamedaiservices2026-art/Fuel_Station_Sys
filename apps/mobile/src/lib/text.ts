/** UTF-8 text to and from base64, without relying on TextDecoder, which the engine may lack. */
export function base64FromText(text: string): string {
  return bytesToBase64(utf8Encode(text));
}

export function textFromBase64(b64: string): string {
  return utf8Decode(base64ToBytes(b64));
}

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function utf8Encode(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function utf8Decode(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i++] ?? 0;
    const next = () => (bytes[i++] ?? 0) & 63;
    let c: number;
    if (b < 0x80) c = b;
    else if (b < 0xe0) c = ((b & 31) << 6) | next();
    else if (b < 0xf0) c = ((b & 15) << 12) | (next() << 6) | next();
    else c = ((b & 7) << 18) | (next() << 12) | (next() << 6) | next();
    out += String.fromCodePoint(c);
  }
  return out;
}

function bytesToBase64(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += ABC.charAt((n >> 18) & 63) + ABC.charAt((n >> 12) & 63);
    out += i + 1 < bytes.length ? ABC.charAt((n >> 6) & 63) : "=";
    out += i + 2 < bytes.length ? ABC.charAt(n & 63) : "=";
  }
  return out;
}

function base64ToBytes(b64: string): number[] {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const at = (k: number) => Math.max(0, ABC.indexOf(clean.charAt(i + k)));
    const v = (at(0) << 18) | (at(1) << 12) | (at(2) << 6) | at(3);
    out.push((v >> 16) & 255);
    if (i + 2 < clean.length) out.push((v >> 8) & 255);
    if (i + 3 < clean.length) out.push(v & 255);
  }
  return out;
}
