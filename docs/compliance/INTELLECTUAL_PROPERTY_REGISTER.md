# Registro de propriedade intelectual

Versão 0.1 · 2026-12-24 · Fontes F-xx em [LEGAL_REQUIREMENTS.md](LEGAL_REQUIREMENTS.md#2-fontes-consultadas-em-2026-12-24). Titular declarado: `[A DEFINIR: nome completo ou razão social do titular]`.

## 1. Inventário

| Grupo | Origem comprovada no repositório | Terceiros? | Risco |
|---|---|---|---|
| Código do jogo (`src/`) | Histórico Git: 66 commits, de 2026-12-04 a 2026-12-24 | Não localizado, exceto bibliotecas e os trechos da seção 4 | Autoria (seção 2) |
| 6 modelos de heróis (`public/models/heroes/*.glb`) | Scripts em `art/blender/heroes/`; o cabeçalho dos 6 arquivos indica o exportador glTF do Blender 5.3 | Ferramenta Blender | Autoria; GPL dos scripts ([LICENSES_AUDIT](LICENSES_AUDIT.md)) |
| 6 retratos, 42 relíquias, 7 artes de bioma; 64 sigilos; 36 equipamentos | `e2e/portraits.mjs`, `e2e/key-art.mjs` e `src/dev/*`; sigilos em `art/blender/sigils/`; equipamentos em `art/blender/gear/` | Não localizado | Autoria; seção 4 |
| Pranchas "Chronicles" (`public/chronicles/`, novas, ainda não commitadas) | `e2e/chronicle-art.mjs`, `src/dev/chroniclePlates.ts` | Não analisado | Autoria; sem registro |
| Música e efeitos | Síntese em tempo real, `src/audio/audio.ts`; não há arquivo de áudio em `public/` | Não | Autoria |
| Textos, nomes, história, tradução PT-BR | `src/data/*`, `src/ui/i18n.ts`, `docs/` | Não localizado | Autoria; vocabulário (seção 5) |
| Fontes Cinzel e Inter, three.js | [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.md) | **Sim**, licenciadas | Baixo |

Origem por arquivo: `docs/ASSET_LICENSES.md` (fonte única). A arte entrou nos commits `d1701c5` a `f86659a` (heróis), `0702452` (sigilos e biomas) e `1a05583` (relíquias).

## 2. Autoria com assistente de IA — QUESTÃO JURÍDICA ABERTA

**Fato.** Código, scripts de arte, textos e os programas que geram imagens e som foram escritos com um assistente de IA (Claude Code), sob direção do proprietário. Os 66 commits trazem `Co-Authored-By: Claude`. Nenhuma imagem veio de um modelo gerador de imagens, segundo `docs/ASSET_LICENSES.md`; mas o código que as desenha teve participação de IA.

**O que se sabe.**
- A Lei 9.610, art. 11, define autor como pessoa física (F-08, NV-T). Não foi localizada norma brasileira que resolva obras feitas com IA.
- Nos EUA, o Copyright Office conclui que instruções (*prompts*) sozinhas não bastam; seleção, arranjo e modificação humanos podem ser protegidos, caso a caso (F-29, NV-T).
- A Anthropic diz que clientes dos termos comerciais mantêm a titularidade dos resultados (F-31, NV-T). Isso é contrato entre as partes, **não** garante proteção autoral. Os termos que valem para a conta usada não foram verificados.

**Consequência.** Não se pode afirmar que todo o conteúdo é protegido por direito autoral, nem que não é. O risco prático é ter menos força contra quem copiar partes. A marca (seção 3) é uma proteção independente disso.

**Registros recomendados desde já:**
1. Diário de direção: data, decisão do proprietário, alternativas recusadas, mudanças pedidas.
2. Guardar os pedidos originais e as aprovações (existem exemplos em `docs/prompts/` e nas revisões em `docs/`).
3. Guardar rascunhos, esboços e edições feitas à mão. Nas obras centrais (heróis, logo, história), aumentar a intervenção humana direta.
4. Não reescrever o histórico Git nem apagar as linhas de coautoria: são prova honesta do processo.

## 3. Marca KAIZZESCAPE

| Item | Situação |
|---|---|
| Busca pública simples da palavra, 2026-12-24 | Sem resultado com o termo exato. Apareceram só nomes parecidos: *Kayzo Unleashed XL* (jogo web do DJ Kayzo) e "Kaizo Slumber" (música) |
| Base de marcas do INPI (Busca Web), USPTO, EUIPO, WIPO | **NÃO CONSULTADAS** |
| Conclusão | **Nenhuma. A ausência de resultado não significa que a marca está livre.** |
| Classes a avaliar | 9 (software) e 41 (entretenimento) da Classificação de Nice — NV-CG |
| Custo oficial | R$ 880,00 por classe (código 389, especificação pré-aprovada) ou R$ 1.720,00 (código 394); 50 % de desconto para alguns perfis (F-23, NV-T). Cotar de novo na data |

Próximo passo: busca profissional por radical (KAIZZ, KAIZ, ESCAPE), nas classes afins, no Brasil e nos países de venda. Buscar também o nome dos heróis. O depósito depende de autorização do proprietário.

## 4. Trechos de shader com aparência de fonte pública

Reconhecidos por conhecimento geral (NV-CG); a origem não foi confirmada. São fórmulas curtas de ruído, muito repetidas em exemplos públicos:

| Local | Trecho | Semelhança | Vai no jogo? |
|---|---|---|---|
| `src/dev/relicPaint.ts:28` | `hash3`, constantes `0.1031, 0.11369, 0.13787` | "Hash without Sine", de Dave Hoskins | Não: só as imagens geradas |
| `src/dev/brush.ts:19` | `hash`, constantes `123.34, 456.21, 45.32` | Tutoriais "The Art of Code" | Não: só as imagens geradas |
| `src/render/fxMaterials.ts:17`, `src/render/seamWindow.ts:65`, `src/render/kits/voidRift.ts:42` | `sin(dot(...)) * 43758.5453` e `127.1, 311.7` | Fórmula de uso geral | Sim |

Em 01/01/2027 o cabeçalho de `brush.ts` passou a dizer de onde vem a fórmula; antes afirmava "no third-party shader". Trocar os dois primeiros mudaria as artes ao gerar de novo. Risco baixo; a decisão de trocar ou creditar segue em REC-12.

## 5. Semelhança com obras de terceiros

A análise existente está em `docs/characters/CHARACTER_DESIGN_GUIDELINES.md` §8 e não é opinião jurídica. Pontos que seguem **pendentes de advogado**:
- vocabulário Weave / Loom / Weaver (jogo *Loom*, 1990; D&D) — risco médio;
- Vessa e a personagem Hornet (*Hollow Knight*) — risco médio;
- Ilunë e Sefa: iconografia religiosa; a revisão cultural não aconteceu.

Busca por nomes de jogos de referência em `src`, `art`, `tools`, `e2e/*.mjs` e `public/licenses`: nenhum uso.

## 6. Proteção disponível

| Meio | Situação |
|---|---|
| Direito autoral do programa | Independe de registro (F-09) |
| Registro de programa de computador no INPI | Disponível; opcional; serve como prova |
| Registro de **jogo eletrônico** no INPI | Previsto em lei (Lei 9.279, art. 2º, VI). O INPI ainda estuda o procedimento; as fontes divergem sobre a consulta pública (aberta ou suspensa) (F-21, F-22) |
| Repositório | Privado, sem arquivo LICENSE. Ver [LICENSES_AUDIT](LICENSES_AUDIT.md#5-licença-do-próprio-projeto) |
