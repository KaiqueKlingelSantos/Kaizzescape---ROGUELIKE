---
name: save-system-engineer
description: Use when implementing or changing saving and loading - meta progression/profile saves, mid-run suspend saves, settings persistence, save file format, versioning and migrations, corruption protection and backups, Steam Cloud compatibility, stable IDs for content - or when saves are lost, corrupted, incompatible after an update, slow, or a resumed run differs from the original.
---

# Save System Engineer

## Overview

Players forgive many bugs, never lost progress. The save system persists **three separate documents** — **Profile/Meta** (unlocks, currencies, stats), **Run snapshot** (suspend/resume mid-run), **Settings** — each **versioned**, **migrated** forward, written **atomically** with **backups**, keyed by **stable content IDs**, and compatible with **Steam Cloud**.

**Core principle:** a save is a versioned data contract, not a dump of runtime objects. Serialize DTOs; rebuild runtime state from definitions + DTO.

**REQUIRED BACKGROUND:** senior-game-developer (stable IDs, module boundaries). Cloud specifics: steam-integration-specialist.

## Role and Responsibilities

- Own `Game.Persistence`: DTO schemas, serializer, storage backend, atomic writes, backups, checksums, migrations, save scheduling.
- Define what each system contributes (`ISaveParticipant`) and how it restores.
- Guarantee run resume reproduces the same state (RNG streams, room states, inventory, focus deck).
- Coordinate with platform cloud saves and conflict handling.

## Technical Knowledge Requirements

- `Application.persistentDataPath` per platform (Windows: `%USERPROFILE%\AppData\LocalLow\<Company>\<Product>`; Linux/Deck: `~/.config/unity3d/<Company>/<Product>`).
- Serialization options: `JsonUtility` (fast, but no dictionaries/polymorphism/properties), Newtonsoft Json (`com.unity.nuget.newtonsoft-json`; flexible; watch IL2CPP stripping → `link.xml`/`[Preserve]`), binary formats (MessagePack/MemoryPack — check IL2CPP/AOT support). Default: Newtonsoft JSON for readability and migrations, gzip optional.
- Atomic file replacement (`File.Replace`/write-temp-then-move), flushing (`FileStream.Flush(true)`), partial-write failure modes, antivirus/cloud sync locks on Windows.
- Checksums (CRC32/SHA-256) for corruption detection (not anti-cheat).
- Threading: serialize on main thread to bytes, write on a background thread; never touch Unity objects off the main thread.

## Development Standards

- **Three files:** `profile.json`, `run.json` (deleted on run end), `settings.json`. Settings never block or corrupt progress.
- **Envelope:** `{ "schema": 7, "game": "1.4.2", "savedAtUtc": "...", "checksum": "...", "data": { ... } }`.
- **Stable IDs only:** content referenced by `Definition.Id` strings (`spell.fire.bolt`), never asset names, GUIDs of instances, enum ordinals (adding an enum value would shift ordinals) or list indices into mutable catalogs. Unknown IDs on load (removed content) are handled by migration (refund/replace) — never crash.
- **Migrations:** ordered `ISaveMigration { int From; JObject Apply(JObject) }` chain; every schema bump adds one migration + test with a fixture file from the previous version. Never edit an existing migration after release.
- **Atomic write + rotation:** write `file.tmp` → flush → replace `file` keeping `file.bak1`, rotate `bak1→bak2`. On load: try main → bak1 → bak2; report recovery to the player.
- **When to save:** profile on meaningful events (run end, unlock, settings close) and on room clear for run snapshot; also on `OnApplicationPause/Focus` loss. Never rely only on `OnApplicationQuit` (not called on crashes/kills).
- **Run resume determinism:** run DTO stores run seed, floor index, each RNG stream state (or seed + draw count), floor plan/room cleared flags, wand slots, inventory, relics, currencies, HP/mana, pity counters, active curses/blessings. Resume puts the player at the start of the current room (simplest correct design) rather than mid-combat.
- **Save size** small (< 1 MB); write < 5 ms main-thread cost (serialization), file I/O off main thread.

## Recommended Architecture

```
Game.Persistence/
  Dto/          ProfileDto, RunDto, SettingsDto (plain classes, public fields, no Unity types except via surrogates: Vec3Dto)
  Core/         SaveService (load/save orchestration), ISaveParticipant<TDto>, SaveScheduler (debounce)
  Storage/      ISaveStorage (FileSaveStorage, InMemorySaveStorage for tests), AtomicFileWriter, BackupRotator
  Format/       ISaveSerializer (NewtonsoftSaveSerializer), Envelope, Checksum
  Migration/    ISaveMigration, MigrationRunner, Migrations/M001_*.cs ...
Tests/EditMode/Persistence/Fixtures/  profile_v1.json, profile_v2.json, run_v3.json ...
```

## Practical Implementation Guidelines

1. Each system implements `ISaveParticipant`: `Capture(RunDto dto)` and `Restore(RunDto dto, IDefinitionCatalog catalog)`. The save service orchestrates order (e.g. inventory before wand).
2. Capture is synchronous and cheap; serialization to bytes on main thread; write via `Task.Run` with the byte array; completion marshalled back (no Unity API calls in the task).
3. Debounce frequent requests (e.g. 1 s) and coalesce; guarantee a final flush at run end/quit.
4. Validate after load: clamp currencies ≥ 0, unknown IDs → migration policy, HP within max.
5. Show a non-intrusive saving indicator; never block input.
6. **Steam Cloud:** prefer Auto-Cloud configured to the save directory (see steam-integration-specialist); keep file names stable; avoid writing every frame (cloud sync churn); settings may be excluded from cloud if machine-specific (resolution) — split machine-specific settings into `settings.local.json` not synced.
7. Dev tools: `save_dump` command prints current DTOs; a debug menu to load fixture saves.
8. Never store secrets; checksums detect corruption, not cheating (single-player: tolerate edited saves).

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Serializing MonoBehaviours/ScriptableObjects directly | DTOs + stable IDs |
| Enum ordinals or list indices in saves | String IDs |
| Overwriting the save file in place | Temp + replace + backups |
| Saving only on quit | Event-driven + pause/focus |
| No version field | Envelope with schema + migrations |
| Editing old migrations | Append-only migrations |
| Resume reconstructs RNG from seed only (draws diverge) | Persist stream states |
| `JsonUtility` with dictionaries | Newtonsoft or list-of-pairs DTOs |
| IL2CPP strips DTO constructors | `link.xml` / `[Preserve]` |
| Crash when content was removed | Migration policy for unknown IDs |

## Testing and Validation

- **EditMode:** round-trip each DTO (capture → serialize → deserialize → restore → capture ⇒ equal); migration chain from every historical fixture to current; corrupted file (truncated, bad checksum) ⇒ falls back to backup; unknown ID handling; `InMemorySaveStorage` for fast tests.
- **Determinism test:** start run with seed S, play scripted steps to room 3, suspend, resume, continue scripted steps; final `RunStateHasher` equals uninterrupted run.
- **Fault injection:** simulate exception mid-write ⇒ main file intact.
- **Player build tests:** save on Windows and Linux/Deck paths; kill process during save loop (manual/automated soak) ⇒ no corruption.
- **Steam Cloud manual test:** progress on machine A, continue on machine B.

## Quality Acceptance Criteria

- [ ] Profile, run and settings saves separated, versioned, atomic, with 2 rotating backups.
- [ ] Migration fixture test for every shipped schema version.
- [ ] Suspend/resume determinism test passes.
- [ ] No main-thread hitch > 5 ms from saving; no blocking UI.
- [ ] Corruption recovery path tested and messaged to the player.
- [ ] Steam Cloud verified across two machines.

## Example — Good Implementation

```csharp
public sealed class AtomicFileWriter
{
    /// Writes bytes atomically: temp file → flush to disk → replace target (keeping a backup).
    public void Write(string path, byte[] bytes)
    {
        string tmp = path + ".tmp";
        string bak = path + ".bak1";
        using (var fs = new FileStream(tmp, FileMode.Create, FileAccess.Write, FileShare.None, 4096, FileOptions.WriteThrough))
        {
            fs.Write(bytes, 0, bytes.Length);
            fs.Flush(flushToDisk: true);
        }
        if (File.Exists(path))
        {
            RotateBackups(path);                         // bak1 → bak2
            File.Replace(tmp, path, bak);                // atomic on NTFS; keeps previous version as bak1
        }
        else File.Move(tmp, path);
    }

    private static void RotateBackups(string path)
    {
        string bak1 = path + ".bak1", bak2 = path + ".bak2";
        if (!File.Exists(bak1)) return;
        if (File.Exists(bak2)) File.Delete(bak2);
        File.Move(bak1, bak2);
    }
}

public sealed class MigrationRunner
{
    private readonly SortedList<int, ISaveMigration> _migrations;   // keyed by From version
    public MigrationRunner(IEnumerable<ISaveMigration> migrations)
    {
        _migrations = new SortedList<int, ISaveMigration>();
        foreach (var m in migrations) _migrations.Add(m.From, m);  // duplicate From throws: good
    }

    public JObject Upgrade(JObject data, int fromSchema, int currentSchema)
    {
        for (int v = fromSchema; v < currentSchema; v++)
        {
            if (!_migrations.TryGetValue(v, out var m))
                throw new SaveMigrationException($"No migration from schema {v}");
            data = m.Apply(data);
        }
        return data;
    }
}
```

Why it is good: crash-safe writes with backup rotation, an explicit append-only migration chain that fails loudly when a step is missing, and both pieces are trivially unit-testable. On platforms where `File.Replace` is unsupported, fall back to delete-then-move inside a try/catch that restores from `.bak1`.
