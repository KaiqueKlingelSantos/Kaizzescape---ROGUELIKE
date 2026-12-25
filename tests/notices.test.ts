import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CREDITS, DESKTOP_CREDITS } from '../src/data/credits';
import { needsWarning } from '../src/ui/warning';

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const NOTICES = readFileSync('public/licenses/THIRD_PARTY_NOTICES.txt', 'utf8');

describe('Credits and licenses', () => {
  const shipped: string[] = Object.keys(json('package.json').dependencies);

  it('has one entry per production dependency, with the version installed', () => {
    expect(CREDITS.map((c) => c.package).sort()).toEqual([...shipped].sort());
    for (const c of CREDITS) expect(c.version, c.package).toBe(json(`node_modules/${c.package}/package.json`).version);
  });

  it('names the desktop engine at the version the package is built with', () => {
    expect(DESKTOP_CREDITS.map((c) => [c.package, c.version])).toEqual([['electron', json('desktop/package.json').devDependencies.electron]]);
  });

  it('carries each whole license text, with the copyright line it shows', () => {
    const marker = { 'MIT': 'Permission is hereby granted', 'SIL OFL 1.1': 'SIL OPEN FONT LICENSE Version 1.1' };
    for (const c of CREDITS) {
      expect(c.text, c.package).toContain(marker[c.license as keyof typeof marker]);
      expect(c.text, c.package).toContain(c.copyright);
      expect(c.text!.length, c.package).toBeGreaterThan(1000);
    }
  });

  it('matches the notice file, which does not say that the game runs every script', () => {
    for (const c of CREDITS) for (const part of [c.name, c.version, c.source]) expect(NOTICES, c.package).toContain(part);
    expect(NOTICES).not.toContain("own\nsource code");
    expect(NOTICES).not.toContain('own source code');
  });
});

describe('Photosensitivity warning', () => {
  it('meets a player without a save, and nobody else', () => {
    expect(needsWarning('fresh', false)).toBe(true);
    expect(needsWarning('main', false)).toBe(false);
    expect(needsWarning('backup', false)).toBe(false);
  });

  it('leaves tests and captures alone', () => {
    expect(needsWarning('fresh', true)).toBe(false);
  });
});
