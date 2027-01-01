import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contentPolicy } from '../desktop/src/assets';
import { pagePolicy } from '../src/platform/pagePolicy';

const html = readFileSync('index.html', 'utf8');
const hash = (s: string) => createHash('sha256').update(s).digest('base64');

/** docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md, rule 5 */
describe('what the page may load', () => {
  const policy = pagePolicy(html, hash);

  it('its own files and nothing from outside', () => {
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toMatch(/https?:|\*|unsafe-eval/);
    expect(policy.split('; ').find((d) => d.startsWith('script-src'))).not.toContain('unsafe-inline');
  });

  it('knows each inline script by its hash', () => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    expect(inline.length).toBeGreaterThan(0);
    for (const m of inline) expect(policy).toContain(`'sha256-${hash(m[1])}'`);
  });

  it('is the same list in the Windows version, which also refuses to be framed', () => {
    expect(contentPolicy(html)).toBe(`${policy}; frame-ancestors 'none'`);
  });
});
