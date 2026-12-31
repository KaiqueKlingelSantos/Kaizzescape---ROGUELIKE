# Mapas e biomas: auditoria (pedido P)

Feita antes das mudanças, com 200 sementes por mundo no gerador real e visitas gravadas na semente 8919 (`imagens/`, linha de cima).
As notas são minhas, vistas em capturas do jogo rodando; ninguém de fora avaliou.

## 1. Relação completa
| Lugar | Onde se define | O que é |
|---|---|---|
| Lar das Tecelãs (hub) | `src/world/hub.ts` | uma sala desenhada à mão, com forja, mercadora, códice, heróis e seis portais |
| Floresta Esquecida | `data/biomes.ts`, `world/dungeon.ts` | andar 1 da Travessia, ou expedição própria |
| Catacumbas Abissais | idem | andar 2, com arena secreta das Gêmeas de Cera |
| Cidadela Carmesim | idem | andar 3 |
| Ruínas Arcanas | idem | andar 4 |
| Dimensão do Vazio | idem | andar 5, com a fenda secreta de Seu Eco |
| Coração da Prisão | `generateHeartFloor` | andar 6: antessala e trono, à mão |
| Mapa da expedição | `ui/map.ts` | tela e minimapa |
| Costura | `ui/screens` | escolha do próximo mundo |

**Em cada andar gerado** (média de 13,1 salas): entrada 11 × 11; de 4 a 6 salas de luta no caminho, de 13 a 20 casas de lado; elite; tesouro,
loja e altar de 9 a 12 casas; sala secreta em 81 % dos andares; arena de 22 × 22; corredores em L de três casas.

**Peças reutilizadas:** um conjunto de muros, colunas e obstáculos por mundo (`render/kits`), 11 marcos de parede por mundo
(`data/surfaces.ts`), três objetos quebráveis por mundo (`data/props.ts`), portas, baús e altares por mundo.

## 2. Avaliação de cada lugar, antes
| Lugar | Nota | O que havia de bom | O que faltava |
|---|---|---|---|
| Lar | 8 | luz, portais, identidade | nada de estrutura |
| Floresta | 7 | quatro formas de sala, mata densa | corredor, salas calmas e arena iguais às dos outros |
| Catacumbas | 7 | nave, abside e cripta alagada | idem |
| Cidadela | 5 | materiais e marcos | **todas** as salas eram retângulos |
| Ruínas | 5 | materiais e marcos | idem, com a mesma planta da Cidadela na mesma semente |
| Vazio | 5 | o céu embaixo | idem; o abismo não aparecia na planta |
| Coração da Prisão | 7 | desenhado à mão | — |
| Salas calmas (todas) | 4 | um marco cada | nenhum obstáculo, nenhum contorno próprio |
| Arenas (cinco) | 5 | desenho do piso de cada chefe | mesma planta e mesmos quatro blocos |
| Corredores (cinco) | 3 | — | a mesma tira reta de três casas |
| Salas secretas | 7 | cena própria por mundo | — (refeitas no pedido L) |
| Costura | 8 | pintura de cada mundo | — |
| Mapa da expedição | 4 | funcionava | caixas cinzas, sem a forma das salas nem a arte do jogo |
| O ar | 2 | — | o mesmo ponto de 0,06 m em todos os mundos: três pixels, invisível |

## 3. Problemas, por ordem de peso
1. Cidadela, Ruínas e Vazio compartilhavam a planta: só a pele mudava.
2. Os corredores eram iguais em todos os mundos.
3. As cinco arenas tinham a mesma cobertura.
4. Entrada, tesouro, loja e altar eram caixas vazias.
5. O mapa não parecia deste jogo e não dizia nada sobre as salas.
6. O ar não se via.

O que já estava bom **não foi refeito**: muros, pisos, luz, marcos, objetos, limites, portas, baús, segredos e a Costura.

## 4. Identidade de cada mundo
| | Floresta | Catacumbas | Cidadela | Ruínas | Vazio | Coração da Prisão |
|---|---|---|---|---|---|---|
| 1. Conceito | a mata que engole os viajantes | ossários que respondem | fortaleza que cobra em sangue | academia que registra tudo | o espaço entre as magias | o tear que segura a prisão |
| 2. Paleta | verde-musgo, terra, lima | osso, violeta frio | granito rosado, sangue-de-boi, âmbar | ardósia azul, latão, papel | obsidiana, violeta, branco | ameixa, madeira, menta |
| 3. Materiais | pedra com musgo, raiz | lápide, osso, cera | blocos com ameias, ferro | estante, ladrilho, cristal | vidro negro, lascas | madeira trançada, fio |
| 4. Arquitetura | clareira, bosque, raiz, recôncavo | nave, abside, cripta | cruz, claustro, linhas de cerco | estantes, rotunda, celas | ilhas, anel partido, borda arrancada | antessala e trono |
| 5. Destaque | árvore-coração | armação do sino | assento da regente | grande índice | tapeçaria do mundo | grande roda e parede de fios |
| 6. Natureza | copas, capim, cogumelos | estalagmites | nenhuma, de propósito | hera | ilhas no céu | nenhuma |
| 7. Luz | quente filtrada pela copa | velas | braseiros | lampiões e glifos | pálida, vinda de baixo | fios acesos |
| 8. Partículas (novas) | folhas, vaga-lumes | almas de vela, pó, névoa | brasas, cinza, fumaça | páginas, pó de glifo | lascas que sobem, pó de estrela | fiapos, pó, névoa |
| 9. Quebráveis | casulo, flor de seiva, esporo | jarro, altar de velas, sino | baú de guerra, bacia, barril | mesa, tinteiro, prisma | carretel, semente, nó | nenhum: andar de chefe |
| 10. O que só há nele | troncos cortam a vista | água negra com calçadas secas | caminho em S e postos de guarda | galerias e corredores longos | abismo que a esquiva cruza | uma luta só |
