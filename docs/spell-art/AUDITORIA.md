# Arte das magias: auditoria (antes de mudar)

Situação de `0d896b9`. Imagens: `imagens/icones-antes.jpg`; efeitos em combate nas duas colunas da esquerda de
`imagens/combate-antes-depois.jpg`.

## O que existe
| Conjunto | Quantidade | De onde vem | Onde aparece |
|---|---|---|---|
| Ícones de sigilos | 64 (10 elementos, 17 formas de lançar, 21 modificadores, 16 fusões) | pincel GLSL próprio, feito offline | HUD, Tear, cartas, Tear de Fusão, coleção |
| Ícones de relíquias | 42 | outro pincel (objetos 3D iluminados) | cartas, coleção |
| Efeitos de combate | 10 elementos × 7 tipos (explosão, tiro, área, armadilha, lança, corrente, impacto) | shaders em tempo real; **nada em comum com os ícones** | combate |
| Pares de elementos | 45 (90 contando qual lidera) | cada lançamento leva no máximo 2 elementos; o último lidera | combate |
| Reações / sinergias | 10 / 19 | dados | combate |

Três ou mais elementos numa magia **não existem** no jogo. Nenhuma fusão nova foi inventada.

## Problemas encontrados
| # | Problema | Decisão |
|---|---|---|
| SA-1 | Quase todos os ícones eram um objeto de néon com núcleo branco, no centro do mesmo céu roxo e azul | Refazer os 64 |
| SA-2 | Esferas, anéis e cometas repetidos: elementos diferentes tinham a mesma silhueta | Um objeto próprio por ícone |
| SA-3 | A explosão e a área mostravam só um dos dois elementos | União no shader |
| SA-4 | O rastro trocava de cor a cada partícula; o impacto tocava os dois efeitos inteiros, um sobre o outro | Um lidera, o outro é detalhe |
| SA-5 | O tiro tinha cabeça de um elemento e cauda do outro | Mesma matéria da cabeça à cauda |
| SA-6 | A explosão usava o **primeiro** elemento; o resto do jogo usa o **último** | O último lidera em tudo |
| SA-7 | Lança: dois cilindros retos com núcleo branco. Corrente: linha de 1 pixel | Matéria de cada elemento |
| SA-8 | As cores estavam repetidas em cinco arquivos e não combinavam entre si | Uma fonte só: `src/data/harmony.ts` |
| SA-9 | O Núcleo da Tempestade abria anéis brancos do tamanho da tela e escrevia o nome duas vezes no mesmo lugar | Raio entre os inimigos; nome uma vez |
| SA-10 | Inimigo congelado e empurrado ficava com os pés presos onde estavam e as pernas esticadas (KZS-098; é do movimento, achado nesta validação) | Corrigido com teste |

## Preservado
As 42 relíquias (objetos bem iluminados, um tema por conjunto), as pinturas dos biomas, as formas das dez explosões e dos
dez tiros aprovadas antes (mudaram cores e excesso de brilho) e toda a simulação: dano, recarga, alcance, colisão e reações.
