/**
 * What the page may load: its own files and its own inline scripts, known by hash, and no other address at all.
 * Alone in this file, with no imports: the web build, the single file and the desktop shell all read it.
 */
export function pagePolicy(html: string, sha256: (text: string) => string): string {
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => ` 'sha256-${sha256(m[1])}'`).join('');
  return [
    "default-src 'none'", `script-src 'self'${inline}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    // blob: is how the glTF loader reads the textures packed inside a hero's file.
    "connect-src 'self' blob:", "base-uri 'none'", "form-action 'none'",
  ].join('; ');
}

/** The same policy written in the page itself, for hosts where nobody sets a header. */
export function withPagePolicy(html: string, sha256: (text: string) => string): string {
  return html.replace('<meta charset="UTF-8" />', (charset) => `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${pagePolicy(html, sha256)}" />`);
}
