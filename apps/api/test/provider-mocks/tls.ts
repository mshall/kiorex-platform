import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Throwaway self-signed localhost certificate, generated at test time with the openssl CLI (nothing is committed). Returns null when openssl is not available (TLS tests then skip). */
export function selfSignedLocalhost(): { key: string; cert: string } | null {
  const dir = mkdtempSync(join(tmpdir(), 'kx-tls-'));
  try {
    const base = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k.pem'), '-out', join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=localhost'];
    try { execFileSync('openssl', [...base, '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'ignore' }); } catch { execFileSync('openssl', base, { stdio: 'ignore' }); } // LibreSSL has no -addext
    return { key: readFileSync(join(dir, 'k.pem'), 'utf8'), cert: readFileSync(join(dir, 'c.pem'), 'utf8') };
  } catch { return null; } finally { rmSync(dir, { recursive: true, force: true }); }
}
