# Auditoria de licenças de software

Versão 0.1 · 2026-12-24 · Base: `package-lock.json`, `node_modules/*/LICENSE`, `dist/` de 2026-12-24. Inventário completo: [SBOM.md](SBOM.md).

## 1. Resultado

| Grupo | Componentes | Licenças |
|---|---|---|
| **Vai no jogo** | 3 | MIT (three), OFL-1.1 (Cinzel, Inter) |
| Só desenvolvimento | 92 | MIT 54, Apache-2.0 24, MPL-2.0 12, ISC 1, BSD-3-Clause 1 |

Não há GPL, AGPL ou LGPL no `package-lock.json`. Não foi identificada incompatibilidade com venda de código fechado; validação jurídica pendente.

## 2. Obrigações do que é distribuído

| Componente | Obrigação | Situação |
|---|---|---|
| three.js 0.187.0 (MIT) | Manter aviso de copyright e licença | Texto em `dist/licenses/`. O minificador remove os comentários do bundle, então a pasta é indispensável |
| Cinzel e Inter 5.3.0 (OFL-1.1) | Acompanhar a licença; não vender a fonte sozinha | Textos em `dist/licenses/`. Os cabeçalhos não declaram "Reserved Font Name" |

As duas falhas da auditoria foram corrigidas em 25/12/2026: o pacote de arquivo único leva as licenças (REC-06) e o jogo tem a tela de créditos (REC-05). A EB Garamond (OFL-1.1) entrou depois desta auditoria e está na tela e em `public/licenses/`.

## 3. Desenvolvimento

- **MPL-2.0 (lightningcss):** ferramenta de build; não é distribuída com o jogo.
- **Playwright:** usado por `e2e/`, mas não consta em `package.json`; depende da instalação da máquina.
- **Python (`.venv-blender`):** contém o Blender como módulo; está só no disco, ignorado pelo Git por um `.gitignore` próprio.

## 4. Blender

Segundo blender.org (F-30, NV-T):
- **O que se cria com o Blender pertence a quem cria.** Favorável aos `.glb`.
- **Scripts que usam a API Python do Blender, se publicados, devem usar licença compatível com a GPL.** Afeta `art/blender/**`.

Hoje o repositório é privado (consulta à API do GitHub em 2026-12-24), e o jogo não inclui esses scripts. **Não publicar nem entregar `art/blender/` a terceiros sem orientação de advogado.**

## 5. Licença do próprio projeto

Não existe arquivo `LICENSE`, e o GitHub também não detecta licença. O `README.md` informa que nenhuma foi escolhida. Em regra, sem licença ninguém recebe permissão para copiar ou distribuir (NV-CG). Para um jogo comercial fechado isso é coerente, mas convém dizer de forma expressa: REC-14. A decisão é do proprietário.

## 6. Versão desktop (futura)

Electron e steamworks.js estão planejados, mas não instalados. Quando entrarem: refazer esta auditoria, incluir os avisos do Electron/Chromium (e do FFmpeg que ele leva) e ler os termos do Steamworks SDK. NV-CG.
