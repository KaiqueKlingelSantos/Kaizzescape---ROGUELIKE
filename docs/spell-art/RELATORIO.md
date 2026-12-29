# Arte das magias: relatório final (pedidos N e Q)

Situação em 29/12/2026. Só aparência: dano, recarga, alcance, colisão, sinergias e sorteios não mudaram.

## 1. Auditado
64 ícones de sigilos, 42 de relíquias, 10 elementos × 7 efeitos de combate, 45 pares de elementos, 16 fusões, 10 reações.
Detalhes e problemas encontrados: `AUDITORIA.md`.

## 2. Preservado
As 42 relíquias, as pinturas dos biomas, as formas das dez explosões e dos dez tiros aprovadas antes (mudaram cor e excesso
de brilho) e a arquitetura: mesmos dados de magias, mesmos desenhistas, mesmos formatos de arquivo.

## 3. Refeito
- **64 ícones**: cada um é uma cena 3D própria, modelada, iluminada e renderizada no Blender por scripts deste projeto
  (`art/blender/sigils/`). Mesmo tamanho de antes (384 px) e praticamente o mesmo peso (1,1 MB no total).
- **Explosão, tiro, área, armadilha, lança, corrente e impacto** com um ou dois elementos.
- **Núcleo da Tempestade** e o letreiro das reações.

## 4. Elementos com paleta nova
Os dez. Cada um tem cinco papéis de cor (principal, secundária, apoio, luz e contraste) em `src/data/harmony.ts`.

## 5. Fusões
As 16 fusões do Tear têm ícone novo e usam a arte nova em combate. Os 45 pares de elementos têm uma união própria.
Nenhuma fusão foi inventada. Três elementos na mesma magia não existem no jogo.

## 6. Regras de harmonia
`HARMONY.md`: o último elemento lidera, o outro vive dentro dele, a costura entre os dois tem cor própria e nunca há mais
de três famílias de cor.

## 7. Arquivos
`src/data/harmony.ts`, `src/render/unionShapes.ts`, `lookTexture.ts`, `strandShapes.ts`, `strandView.ts`, `blastShapes.ts`,
`boltShapes.ts`, `fieldShapes.ts`, `spellVfx.ts`; `art/blender/paint_sigils.py` e `art/blender/sigils/`; `public/sigils/`.

## 8. Testes e o que foi visto
| Verificação | Resultado |
|---|---|
| Regras de cor (`tests/harmony.test.ts`) e suíte completa | Passam |
| 100 combinações (10 elementos + 90 pares, contando quem lidera) de explosão, tiro, área, lança e impacto | Vistas uma a uma: `imagens/pares-*.jpg` |
| Correntes e armadilhas | Vistas: `pares-correntes.jpg`, `pares-armadilhas.jpg` |
| 8 pares em combate real, seis mundos | Vistos, com antes e depois |
| As 16 fusões em combate real (Ruínas e Floresta) | Vistas: `imagens/fusoes-em-combate.jpg` |
| Três fusões ao mesmo tempo, com cinco inimigos | Vistas: `imagens/fusoes-simultaneas.jpg`. Herói, inimigos e números continuam legíveis |
| "Reduzir clarões" ligado | Visto em duas fusões e na cena com três |
| Ícones no Tear, nas cartas, nos caminhos, no Santuário e no HUD (1280×800 em inglês e 1920×1080 em português) | 10 telas, nenhuma falha de layout |
| Desenhos por quadro com as fusões em Alta | 99 a 117 (teto: 280) |

## 9. Pendente
- Ninguém jogou nem opinou: a aprovação da arte é do dono.
- FPS em placa de vídeo real não foi medido; aqui o jogo roda por software.
- O golpe básico (Weave Strike) muda junto com as armas (pedido R).

## 10. Antes e depois
`imagens/icones-antes-depois.jpg` e `imagens/combate-antes-depois.jpg`.
