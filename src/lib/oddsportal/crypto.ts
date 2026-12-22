import { createDecipheriv, pbkdf2Sync } from "node:crypto";
import { gunzipSync } from "node:zlib";

/** Keys from OddsPortal public client bundle (rotate occasionally). */
const PASS = Buffer.from(
  "Sio4c1EhcCQ3YURfZlIyeVdAZ0huKjNiVnAjc0FkTGRfaw==",
  "base64"
).toString("utf8");
const SALT = Buffer.from(
  "NWI5YThmMmMzZTZkMWE0YjdjOGU5ZDBmMWEyYjNjNGQ=",
  "base64"
).toString("utf8");

const B64_CHUNK = /^[A-Za-z0-9+/]+={0,2}$/;

function parseEncryptedPayload(raw: string): {
  ciphertextBase64: string;
  ivHex: string;
} | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return null;
  }
  const tryBlob = (blob: string) => {
    try {
      const latin = Buffer.from(blob, "base64").toString("latin1");
      const colon = latin.lastIndexOf(":");
      if (colon <= 0) return null;
      const ivHex = latin.slice(colon + 1);
      if (ivHex.length !== 32 || !/^[0-9a-fA-F]+$/.test(ivHex)) return null;
      return { ciphertextBase64: latin.slice(0, colon), ivHex };
    } catch {
      return null;
    }
  };

  if (trimmed.length >= 32 && trimmed.length % 4 === 0 && B64_CHUNK.test(trimmed)) {
    const tailStart = Math.max(0, trimmed.length - 48);
    const tail = trimmed.slice(tailStart - (tailStart % 4));
    const tailLatin = Buffer.from(tail, "base64").toString("latin1");
    const colon = tailLatin.lastIndexOf(":");
    if (colon !== -1 && /^[0-9a-fA-F]{32}$/.test(tailLatin.slice(colon + 1))) {
      const parsed = tryBlob(trimmed);
      if (parsed) return parsed;
    }
  }

  for (const blob of (trimmed.match(/[A-Za-z0-9+/=]{32,}/g) ?? []).slice(0, 8)) {
    const parsed = tryBlob(blob);
    if (parsed) return parsed;
  }
  return null;
}

function ungzipMaybe(buf: Uint8Array): Buffer {
  let t = Buffer.from(buf);
  for (let i = 0; i < 3; i++) {
    if (t.length >= 2 && t[0] === 0x1f && t[1] === 0x8b) {
      t = Buffer.from(gunzipSync(t));
    } else {
      break;
    }
  }
  return t;
}

export function decryptOddsPortalPayload(raw: string): string {
  const enc = parseEncryptedPayload(raw);
  if (!enc) return raw.trim();

  const key = pbkdf2Sync(PASS, SALT, 1000, 32, "sha256");
  const iv = Buffer.from(enc.ivHex, "hex");
  const decipher = createDecipheriv("aes-256-cbc", key, iv);
  const plain = ungzipMaybe(
    Buffer.concat([
      decipher.update(Buffer.from(enc.ciphertextBase64, "base64")),
      decipher.final(),
    ])
  );
  return plain.toString("utf8");
}

export function parseOddsPortalJson<T = unknown>(raw: string): T {
  const text = decryptOddsPortalPayload(raw);
  return JSON.parse(text) as T;
}