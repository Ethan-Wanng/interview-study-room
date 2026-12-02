import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { env } from 'cloudflare:workers';

const ENC_PREFIX = 'enc:v1:';
const DEV_FALLBACK_SECRET = 'isr-local-dev-root-secret-v1';

function rawRootSecret(): string {
 const cf = env as unknown as Record<string, string | undefined>;
 const proc = typeof process !== 'undefined' ? process.env : undefined;
 return (
  cf?.AI_CONFIG_SECRET ||
  proc?.AI_CONFIG_SECRET ||
  cf?.AUTH_SECRET ||
  proc?.AUTH_SECRET ||
  cf?.ADMIN_BOOTSTRAP_HASH ||
  proc?.ADMIN_BOOTSTRAP_HASH ||
  cf?.DEEPSEEK_API_KEY ||
  proc?.DEEPSEEK_API_KEY ||
  DEV_FALLBACK_SECRET
 );
}

/** Derive a domain-separated 64-char hex secret from the deployment root secret. */
export function deriveDomainSecret(domain: string): string {
 return createHmac('sha256', 'isr-domain:' + domain)
  .update(rawRootSecret())
  .digest('hex');
}

function deriveAesKey(): Buffer {
 return createHmac('sha256', 'isr-aes-256-gcm-v1')
  .update(rawRootSecret())
  .digest();
}

/** Encrypt a user-supplied API key with AES-256-GCM before persisting to D1. */
export function encryptApiKey(plain: string): string {
 const trimmed = plain.trim();
 if (!trimmed) return '';
 if (trimmed.startsWith(ENC_PREFIX)) return trimmed;
 const iv = randomBytes(12);
 const cipher = createCipheriv('aes-256-gcm', deriveAesKey(), iv);
 const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
 const tag = cipher.getAuthTag();
 return `${ENC_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** Decrypt a stored API key (supports legacy plaintext rows transparently). */
export function decryptApiKey(stored: string): string {
 const raw = (stored || '').trim();
 if (!raw) return '';
 if (!raw.startsWith(ENC_PREFIX)) return raw;
 try {
  const rest = raw.slice(ENC_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 3) return '';
  const [ivHex, tagHex, cipherHex] = parts;
  if (!/^[a-f0-9]{24}$/i.test(ivHex) || !/^[a-f0-9]{32}$/i.test(tagHex) || !/^[a-f0-9]+$/i.test(cipherHex)) {
   return '';
  }
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const ciphertext = Buffer.from(cipherHex, 'hex');
  const decipher = createDecipheriv('aes-256-gcm', deriveAesKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
 } catch {
  return '';
 }
}
