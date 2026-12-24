import { describe, expect, it } from 'vitest';
import { csvCell, exportName, roomsCsv, runsCsv, sessionsCsv, toExport, toJson } from '../src/playtest/exporter';
import { readExport } from '../src/playtest/schema';
import { fakeRun, fakeSession } from './playtest-fixture.test';

describe('Playtest export', () => {
  it('a file read back is the same data', () => {
    const s = fakeSession({ runs: [fakeRun({ rooms: [{ floor: 1, index: 0, biome: 'biome.forgotten_forest', type: 'start', seconds: 4.5, cleared: false, damage: 0 }], offers: [{ kind: 'sigil', offered: ['sigil.echo', 'sigil.multishot'], taken: 'sigil.echo' }] })] });
    const back = readExport(toJson(toExport([s], { at: '2026-01-02T00:00:00.000Z', gameVersion: '0.1.0', trimmed: 2 })));
    expect(back.ok && back.data.sessions).toEqual([s]);
    expect(back.ok && back.data.trimmedSessions).toBe(2);
  });

  it('refuses what is not an export, a newer version and broken text, each with its reason', () => {
    expect(readExport('{')).toEqual({ ok: false, problem: 'json' });
    expect(readExport('{"a":1}')).toEqual({ ok: false, problem: 'format' });
    expect(readExport('{"format":"kzs-playtest","version":99,"sessions":[]}')).toEqual({ ok: false, problem: 'version' });
  });

  it('drops damaged sessions, counts them, and refuses text that is not an id', () => {
    const good = fakeSession({ runs: [fakeRun({ hero: 'char.kaizz', loom: ['sigil.echo', '<img src=x onerror=alert(1)>'] })] });
    const r = readExport(JSON.stringify({ format: 'kzs-playtest', version: 1, exportedAt: 'x', sessions: [good, 7, { id: 'only' }, { ...good, participant: 'Maria Silva <maria@example.com>' }] }));
    expect(r.ok && r.dropped).toBe(3);
    expect(r.ok && r.data.sessions[0].runs[0].loom).toEqual(['sigil.echo']);
  });

  it('a session without an explicit human mark is read as automated', () => {
    const r = readExport(JSON.stringify({ format: 'kzs-playtest', version: 1, sessions: [{ ...fakeSession(), build: undefined }] }));
    expect(r.ok && r.data.sessions[0].build).toBe('automated');
  });

  it('quotes CSV cells and defuses spreadsheet formulas', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"\nbye')).toBe('"say ""hi""\nbye"');
    for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx']) expect(csvCell(bad).replace(/^"/, '').startsWith("'"), bad).toBe(true);
    expect(csvCell(-3.5)).toBe('-3.5');
    expect(csvCell(null)).toBe('');
    expect(csvCell(true)).toBe('true');
    expect(csvCell(1.5, 'br')).toBe('1,5');
    expect(csvCell('a;b', 'br')).toBe('"a;b"');
  });

  it('writes one row per session, run and room, with a header of the same width', () => {
    const room = { floor: 1, index: 2, biome: 'biome.forgotten_forest', type: 'boss', seconds: 61, cleared: true, damage: 12 };
    const s = fakeSession({ runs: [fakeRun({ rooms: [room, room] }), fakeRun({ result: 'defeat', defeat: { biome: 'biome.forgotten_forest', floor: 1, roomType: 'boss', cause: { kind: 'ranged', id: null, element: null, certainty: 'unknown' }, foes: ['enemy.warden'] } })] });
    for (const [csv, rows] of [[sessionsCsv([s]), 1], [runsCsv([s]), 2], [roomsCsv([s]), 2]] as const) {
      const lines = csv.trimEnd().split('\r\n');
      expect(lines).toHaveLength(rows + 1);
      expect(new Set(lines.map((l) => l.split(',').length)).size).toBe(1);
    }
    expect(runsCsv([s])).toContain('defeat');
  });

  it('names the file by anonymous id and day only', () => {
    expect(exportName('abcdef12-3456', '2026-01-02T10:00:00.000Z')).toBe('kaizzescape-playtest-abcdef12-2026-01-02.json');
  });
});
