# SBOM — inventário de componentes

Versão 0.1 · gerado em 2026-12-24 a partir de `package-lock.json`. Versão para máquinas: [`sbom.cdx.json`](sbom.cdx.json) (CycloneDX 1.5).

Comando: `npm sbom --sbom-format cyclonedx --package-lock-only > docs/compliance/sbom.cdx.json`. Refazer a cada mudança de dependência.

Total: 95 pacotes. Todos vêm de registry.npmjs.org e têm hash de integridade no lock. O JSON marca os de desenvolvimento com `cdx:npm:package:development`.

## 1. Vai no jogo (3)

| Componente | Versão | Licença | Uso |
|---|---|---|---|
| @fontsource/cinzel | 5.3.0 | OFL-1.1 | Títulos (pesos 600 e 700) |
| @fontsource/inter | 5.3.0 | OFL-1.1 | Interface (pesos 400, 600 e 800) |
| three | 0.187.0 | MIT | Renderização 3D, com EffectComposer, UnrealBloomPass, GLTFLoader, SkeletonUtils e BufferGeometryUtils |

## 2. Só desenvolvimento (92)

### 2.1 Pacotes (43)

| Componente | Versão | Licença |
|---|---|---|
| @dimforge/rapier3d-compat | 0.12.0 | Apache-2.0 |
| @jridgewell/resolve-uri | 3.1.3 | MIT |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT |
| @jridgewell/trace-mapping | 0.3.31 | MIT |
| @oxc-project/types | 0.160.0 | MIT |
| @rolldown/pluginutils | 1.1.1 | MIT |
| @tweenjs/tween.js | 23.1.3 | MIT |
| @types/chai | 5.2.3 | MIT |
| @types/deep-eql | 4.0.2 | MIT |
| @types/estree | 1.0.11 | MIT |
| @types/node | 22.20.7 | MIT |
| @types/stats.js | 0.17.4 | MIT |
| @types/three | 0.187.0 | MIT |
| @types/webxr | 0.5.24 | MIT |
| @vitest/mocker | 5.1.2 | MIT |
| @vitest/spy | 5.1.2 | MIT |
| assertion-error | 2.0.1 | MIT |
| chai | 6.3.0 | MIT |
| detect-libc | 2.1.2 | Apache-2.0 |
| es-module-lexer | 2.3.2 | MIT |
| estree-walker | 3.0.3 | MIT |
| expect-type | 1.4.0 | Apache-2.0 |
| fdir | 6.5.0 | MIT |
| fflate | 0.8.3 | MIT |
| lightningcss | 1.33.0 | MPL-2.0 |
| magic-string | 1.4.5 | MIT |
| meshoptimizer | 1.1.1 | MIT |
| nanoid | 3.3.20 | MIT |
| obug | 3.0.0 | MIT |
| picocolors | 1.1.1 | ISC |
| picomatch | 4.0.7 | MIT |
| postcss | 8.5.34 | MIT |
| rolldown | 1.3.4 | MIT |
| source-map-js | 1.3.0 | BSD-3-Clause |
| std-env | 4.3.0 | MIT |
| tinybench | 6.2.5 | MIT |
| tinyexec | 1.4.0 | MIT |
| tinyglobby | 0.2.17 | MIT |
| typescript | 7.0.2 | Apache-2.0 |
| undici-types | 6.21.0 | MIT |
| vite | 8.4.1 | MIT |
| vitest | 5.1.2 | MIT |
| why-is-node-running | 3.2.1 | MIT |

### 2.2 Opcionais por plataforma (49; só os da máquina são instalados)

| Família | Versão | Licença | Qtde. |
|---|---|---|---|
| @rolldown/binding-* | 1.3.4 | MIT | 16 |
| @typescript/typescript-* | 7.0.2 | Apache-2.0 | 20 |
| fsevents | 2.3.3 | MIT | 1 |
| lightningcss-* | 1.33.0 | MPL-2.0 | 11 |
| napi-windows-process-start-time | 0.1.0 | MIT | 1 |

## 3. Fora do npm

| Componente | Uso | Observação |
|---|---|---|
| Blender (`bpy` 5.3.1) e exportador glTF | Gera os heróis | Só desenvolvimento; versão conforme `docs/ASSET_LICENSES.md` |
| Playwright e Chromium | Testes e2e | Só desenvolvimento; versão não fixada no projeto |
| Node.js 22 | Build | Só desenvolvimento |
