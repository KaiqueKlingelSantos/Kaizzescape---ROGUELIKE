import cinzel from '../../public/licenses/Cinzel-OFL-1.1.txt?raw';
import garamond from '../../public/licenses/EB-Garamond-OFL-1.1.txt?raw';
import inter from '../../public/licenses/Inter-OFL-1.1.txt?raw';
import three from '../../public/licenses/three.js-MIT.txt?raw';

/**
 * Third-party work that ships with the game (docs/ASSET_LICENSES.md §2, spec docs/specs/SAFETY_AND_CREDITS.md). The texts
 * are built into the game, so they are readable offline and travel with the single-file build. `tests/notices.test.ts`
 * compares this list with the production dependencies.
 */
export interface Credit {
  /** The npm package it comes from. */
  package: string;
  name: string;
  version: string;
  /** What the game uses it for: the text key `credits.use.<use>`. */
  use: 'render' | 'titles' | 'interface' | 'codex' | 'engine';
  copyright: string;
  license: string;
  source: string;
  /** The whole license, in its original language. Without one, the texts are files beside the game. */
  text?: string;
}

const OFL = 'SIL OFL 1.1';

export const CREDITS: readonly Credit[] = [
  { package: 'three', name: 'three.js', version: '0.187.0', use: 'render', copyright: 'Copyright © 2010-2026 three.js authors', license: 'MIT', source: 'https://github.com/mrdoob/three.js', text: three },
  { package: '@fontsource/cinzel', name: 'Cinzel', version: '5.3.0', use: 'titles', copyright: 'Copyright 2020 The Cinzel Project Authors', license: OFL, source: 'https://github.com/NDISCOVER/Cinzel', text: cinzel },
  { package: '@fontsource/inter', name: 'Inter', version: '5.3.0', use: 'interface', copyright: 'Copyright 2016 The Inter Project Authors', license: OFL, source: 'https://github.com/rsms/inter', text: inter },
  { package: '@fontsource/eb-garamond', name: 'EB Garamond', version: '5.3.1', use: 'codex', copyright: 'Copyright 2017 The EB Garamond Project Authors', license: OFL, source: 'https://github.com/octaviopardo/EBGaramond12', text: garamond },
];

/** Only in the Windows version. `LICENSE` and `LICENSES.chromium.html` stand at the root of its package. */
export const DESKTOP_CREDITS: readonly Credit[] = [
  { package: 'electron', name: 'Electron', version: '45.8.2', use: 'engine', copyright: 'Copyright (c) Electron contributors, Copyright (c) 2013-2020 GitHub Inc.', license: 'MIT', source: 'https://github.com/electron/electron' },
];
