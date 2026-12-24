import { createHash } from 'node:crypto';
import path from 'node:path';

/** The game's own address inside the shell. No web server and no `file://`. */
export const SCHEME = 'kaizz';
export const HOST = 'game';
export const START_URL = `${SCHEME}://${HOST}/index.html`;

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.glb': 'model/gltf-binary', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

export function mimeOf(file: string): string {
  return TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

/** The file behind an address, or null for anything outside the game's folder. */
export function resolveAsset(root: string, url: string): string | null {
  let rel: string;
  try {
    const u = new URL(url);
    if (u.protocol !== `${SCHEME}:` || u.host !== HOST) return null;
    rel = decodeURIComponent(u.pathname);
  } catch {
    return null;
  }
  // Names the game ships never hold these; on Windows a backslash or a colon would leave the folder.
  if (/[\\:\0]/.test(rel) || rel.split('/').includes('..')) return null;
  const file = path.join(root, rel === '/' ? 'index.html' : rel);
  return file.startsWith(root + path.sep) ? file : null;
}

/** Content security policy of the page: its own files, its own inline script by hash, no other address at all. */
export function contentPolicy(html: string): string {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => ` 'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join('');
  return [
    "default-src 'none'", `script-src 'self'${hashes}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    // blob: is how the glTF loader reads the textures packed inside a hero's file.
    "connect-src 'self' blob:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ].join('; ');
}
