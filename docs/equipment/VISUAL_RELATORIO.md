# Arte dos equipamentos e equipamento visível no herói: relatório (pedido T)

30/12/2026. Projeto e orçamento: `VISUAL_PROJETO.md`. O trabalho foi feito em etapas por um só executor; **nenhum agente paralelo foi
executado**. Tudo aqui foi visto e medido num navegador com desenho por software. Falta uma placa de vídeo real, e falta gente jogando.

## 1. Diagnóstico inicial
| Parte | Antes |
|---|---|
| Peça no chão, nas costas e na mão | uma forma por categoria, recolorida |
| Capacete, armadura, luvas, botas, amuleto, anel | mudavam os números e **não apareciam no herói** |
| Raridade | só na moldura do ícone |
| Tela de equipamento | comparação boa, herói num retrato parado |

## 2. Problemas encontrados no caminho
| Problema | O que foi feito |
|---|---|
| Peças simples sobre heróis esculpidos pareciam de outro jogo | as peças passaram a ser esculpidas e pintadas pelo mesmo processo |
| No Lar, o herói andava **sem** o que o arsenal dizia estar vestido | o Lar e o menu vestem o herói e acompanham cada troca |
| Com o braço erguido, a manga acabava antes da ombreira (Kaizz) | a armadura só esconde o começo do braço |
| A estola de Orin e os babados de Vessa atravessavam o manto | o que a peça substitui sai inteiro |
| No achado no chão, equipava-se sem ver a peça no corpo | o herói aparece ao lado e prova a peça em foco |
| Na filmagem de testes, o inimigo nascia dentro do muro e a morte não era mostrada | ferramenta corrigida; ferimento e queda refilmados |

## 3. Equipamentos redesenhados
**18 peças de vestir** (três por espaço), em 5 raridades, e as **18 armas** da primeira parte do pedido:

| Espaço | Peças |
|---|---|
| Cabeça | Capuz da Vigília (pano e pele), Fronte de Ferro (elmo fechado), Olho do Arquivista (lente e engrenagem) |
| Corpo | Placa do Guardião, Manto do Arcanista (gola alta e estola escrita), Jaula do Colosso (costelas em brasa, punhos nos ombros) |
| Mãos | faixas, manoplas de couro e aço, Mãos da Colheita (douradas, com garras) |
| Pés | botas forradas, grevas de raiz viva, Passos do Vazio (rachaduras de luz) |
| Pescoço | medalhão de brasa, amuleto da maré, Último Suspiro |
| Dedo | anel da colheita, aro do duelista, Convergência |

**Raridade no corpo:** comum em ferro escuro; incomum com friso de bronze; rara com friso de prata e pedras; épica com friso lilás de
brilho discreto; lendária com forma e metal próprios. A diferença se lê sem brilho.

## 4. Como funciona
1. O Blender esculpe cada peça sobre o corpo de cada herói e grava **um arquivo por herói** (cerca de 1,2 MB): formas, pesos nos ossos,
   três imagens comuns às 18 peças e a lista do que cada peça cobre.
2. O jogo une o que está vestido em **uma malha só**, presa ao mesmo esqueleto. O corpo coberto deixa de ser desenhado.
3. A troca acontece no quadro seguinte, sem recarregar a cena; uma luz sobe pela peça em 0,45 s e o som é o mesmo de equipar.
4. Só as roupas do herói da partida ficam na memória. Sem o arquivo, o herói joga com a própria roupa.
5. Peça nova: uma função em `art/blender/gear/dress.py`. Ela pergunta ao corpo onde estão ombro, cintura e punho, e serve aos seis.

## 5. Compatibilidade por herói
| Herói | Particularidade resolvida |
|---|---|
| Kaizz | o cachecol fica sob a gola; o capuz próprio sai com qualquer capacete |
| Brann | ombreiras próprias saem com armadura; a lanterna continua |
| Vessa | gola alta e saia mantidas; o capuz cobre o coque |
| Orin | chapéu, estola e barba dão lugar à peça; o astrolábio continua |
| Sefa | flutua: botas e grevas apontam para baixo com os pés; a faixa e a âncora continuam |
| Ilunë | luvas nos braços de cima; o véu continua sem rosto sob o elmo; a roca continua |

Capturas reais do jogo: `relatorio/vestidos-antes-depois.webp` (em cima, a versão anterior com seis peças e arma equipadas; embaixo, a
nova com as mesmas peças) e `relatorio/vestidos-movimento.webp` (parado, corrida, esquiva, magia, golpe, ferimento, queda).

## 6. Testes executados
| Teste do pedido | Como | Resultado |
|---|---|---|
| Cada espaço e cada raridade | `e2e/worn.mjs`: 18 peças × 5 raridades × 6 heróis no jogo real, conferidas um quadro depois | 110 verificações, todas aprovadas |
| Substituição | 36 trocas seguidas; geometrias, texturas e programas contados antes e depois | nada sobra |
| Coleta | achado no chão: provar, vestir, conferir | passou |
| Equipar automático | não existe; continua manual, como era | não se aplica |
| Corrida, esquiva, magia, golpe, ferimento, queda | filmagem no jogo e 8 poses de 8 animações por herói, vistas uma a uma | sem peça solta; ver §7 |
| Derrota, renascimento, troca de cena | novo andar; derrota e volta ao Lar | passou |
| Persistência | página fechada no meio da jornada e continuada; arsenal do perfil | as mesmas peças |
| Inventário igual ao herói | regra, herói no mundo e herói da tela comparados | iguais |
| Peças entre si | três conjuntos completos em cada herói; amuleto ajustado a cada armadura | vistos |

**Desempenho:** uma roupa inteira lendária custa **uma chamada de desenho a mais** (duas no Orin: a segunda é a sombra) e de 3 100 a 4 900 triângulos, já com a sombra; trocar 36 vezes não deixa nada para trás na memória de vídeo. O custo na placa de vídeo real não foi medido.

**Portões do projeto:** tipos sem erro; testes de unidade aprovados (quatro falharam por tempo com a máquina ocupada por jogos abertos; os
mesmos arquivos passaram sozinhos, 98 de 98); 12 de 12 medições de desempenho; versões web e de playtest montadas; bateria no navegador com
27 passos, todos aprovados (cinco mundos, teclado, controle, telas em dois tamanhos, os seis heróis, o Lar, expedição completa, crônicas,
exploração, aulas, recuperação, uso prolongado e piloto automático de 25 minutos de jogo).

## 7. Pendências
- Pequenos cruzamentos que ainda existem em poses extremas: a perna de trás de Vessa toca a cauda da saia na corrida (já acontecia com a
  roupa própria), e folhas das grevas tocam a barra da saia.
- **Seu Eco** ainda usa o corpo antigo e não veste o equipamento (entra na revisão desse chefe).
- A seleção de heróis mostra cada um com a própria roupa, de propósito: é a apresentação do personagem.
- Em janelas estreitas, a tela do achado dá o espaço ao texto e não mostra o herói. Com dois achados de chefe, isso inclui 1280 × 800.
- Sons não foram ouvidos por uma pessoa. Nenhum jogador testou.

## 8. Critérios de aceite
| | Critério | Situação |
|---|---|---|
| 1 | qualidade melhor que antes | atendido nas capturas; **falta a opinião do dono** |
| 2 | silhuetas e materiais próprios | atendido |
| 3 | aparece no herói | atendido, seis heróis |
| 4 | imediato | atendido: um quadro |
| 5 | respeita proporções | atendido: molde por herói |
| 6 | sem atravessamento grave | atendido nas poses vistas |
| 7 | inventário e herói iguais | atendido |
| 8 | raridade perceptível | atendido |
| 9 | desempenho | dentro do orçamento de desenho; quadros por segundo não medidos em placa real |
| 10 | sistemas existentes | atendido pelos testes do §6 |

## 9. Arquivos
**Novos:** `art/blender/gear/{body,dress}.py`, `art/blender/export_worn.py`, `public/models/worn/*.bin`, `src/render/{wornGear,clothes,wornLoader,heroFigure}.ts`,
`tests/{worn-gear,worn-play}.test.ts`, `e2e/worn.mjs`. **Alterados:** `art/blender/kzs/bake.py` (os heróis saem byte a byte iguais),
`src/render/{entities,worldView,renderer,dispose}.ts`, `src/meta/runSetup.ts`, `src/app/main.ts`, `src/ui/{wardrobe,gearFind,arsenalScreen,loom,context,icons,i18n}.ts`,
`src/ui/styles.css`, `src/data/{artDirection,gearVfx}.ts`. Regras de combate, sorteio de peças e formato do save não mudaram.
