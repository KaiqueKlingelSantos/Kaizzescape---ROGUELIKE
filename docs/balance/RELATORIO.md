# Relatório final de balanceamento

Pedido: "Project Ascension IV — Total Game Balancing Overhaul". Feito por um só agente, em etapas que cobriram as dez
especialidades; **nenhum agente paralelo foi usado**. Todas as medidas são simulações ou testes automatizados. **Nenhuma
pessoa jogou esta versão**, e por isso o jogo não está declarado balanceado: está medido, corrigido e pronto para gente
jogar.

## 1. Diagnóstico inicial
A cura não tinha teto, os bônus de dano se multiplicavam, os chefes não cresciam com o andar e o ouro sobrava. Os quatro
juntos deixavam o fim do jogo mais fácil que o começo. Detalhe em [AUDITORIA.md](AUDITORIA.md).

## 2. Sistemas auditados
Heróis, armas, sigilos, elementos e fusões, relíquias e conjuntos, equipamento, inimigos, chefes, mundos, Travessia,
loja, Forja, Mercadora, Constelação, cura e mana. Sigilos, fusões e armas usam medições anteriores (Tear 2.0 e Maestria).

## 3. Problemas críticos
| Problema | Situação |
|---|---|
| Cura sem limite (até 366 de vida por segundo) | Corrigido: 12 por segundo, tudo somado |
| Dificuldade da Travessia caía a cada andar | Corrigido em parte: o fim voltou a pesar; Ruínas e Vazio ainda são os andares mais leves |

## 4. Problemas de balanceamento
Corrigidos: multiplicadores empilhados, curva dos portais, ouro sem escolha, preço único de relíquia, sete relíquias sem
valor, conjunto de ouro forte demais. Os de baixa gravidade estão em "Pendências".

## 5 a 7. Mudanças, valores e justificativas
Em [MUDANCAS.md](MUDANCAS.md), uma por uma, com a tabela pedida.

## 8. Simulações
**Jornada de um perfil novo** (12 perfis por herói; portal vencido na primeira tentativa, %):

| Herói | Floresta | Catacumbas | Cidadela | Ruínas | Vazio | Coração | Travessia | Luta total |
|---|---|---|---|---|---|---|---|---|
| Kaizz | 92 | 83 | 83 | 100 | 100 | 75 | 96 | 41 min |
| Brann | 58 | 100 | 92 | 100 | 100 | 92 | 92 | 52 min |
| Vessa | 83 | 83 | 100 | 92 | 100 | 92 | 96 | 61 min |
| Orin | 50 | 83 | 83 | 92 | 100 | 75 | 92 | 48 min |
| Sefa | 50 | 92 | 67 | 100 | 100 | 92 | 83 | 44 min |
| Ilunë | 75 | 58 | 83 | 100 | 100 | 67 | 92 | 49 min |
| Kaizz, sem comprar nada no Lar | 92 | 67 | 58 | 100 | 92 | 58 | 75 | 47 min |
| Brann, sem comprar nada no Lar | 58 | 75 | 75 | 100 | 100 | 67 | 83 | 61 min |

Dos 96 perfis, 94 venceram todos os portais em até 12 tentativas. Os dois que pararam eram Brann, no Coração, com um
robô que repete a mesma estratégia: um deles chegou lá **sem nunca ter achado uma arma**. Com 12 perfis por linha, uma
diferença de 15 pontos entre heróis pode ser acaso.

**Sem o equipamento guardado** o Coração é quase impossível para o robô (0 % sem compras, 43 % com todas). Um jogador só
chega lá com cerca de cinco peças, mas a dependência existe.

## 9. Testes
| Verificação | Resultado |
|---|---|
| Testes de unidade | 2 089 passaram, 0 falhas, 22 pulados (as sondas de medição) |
| Tipos (`tsc`) e build web | Sem erros |
| Desempenho da simulação | 12 de 12 |
| Bateria no navegador (27 etapas) | 26 passaram de primeira. A partida automática estourou o prazo de 9 min nesta máquina sem placa de vídeo; repetida sozinha com 25 min, passou 8 de 8 |
| Textos das relíquias alteradas | Vistos no jogo em 1280×800, em inglês: cabem no cartão |

Regras novas presas por `tests/balance.test.ts` (9 testes): teto de cura, soma dos bônus, vida dos chefes, nível da
Travessia, preços e o limite de um golpe a dois terços da vida do herói mais frágil. Testes que afirmavam as regras
antigas foram atualizados porque a regra mudou de propósito.

**Não verificado:** jogo com pessoas, sons, placa de vídeo real, Windows, controle físico, celular.

## 10. Heróis e armas
- **Mais fácil de começar:** Kaizz. **Mais difíceis no primeiro portal:** Orin e Sefa (50 %), coerente com heróis que se
  desbloqueiam depois.
- **Mais lentas as lutas:** Vessa e Brann. Vessa pode levar mais de dez minutos contra o Soberano na mão do robô, que
  luta de longe com um Tear de curto alcance. A vida do chefe cai sempre; não é travamento.
- Nenhum herói é obrigatório: os seis terminam os seis mundos e a Travessia (Brann, em 11 de 12 perfis).
- Armas: sem mudança. A comparação está em [docs/equipment/RELATORIO.md](../equipment/RELATORIO.md).

## 11. Builds (20 lutas por etapa contra o chefe do mundo; vitórias %)
| Build | Início | Meio | Fim | Duração no fim | Ponto fraco |
|---|---|---|---|---|---|
| Crítico alto | 100 | 95 | 100 | 36 s | Depende de relíquias de crítico |
| Velocidade de ataque | 100 | 80 | 95 | 54 s | Mana |
| Dano mágico | 0 | 45 | 100 | 19 s | Começo fraco |
| Controle de grupo | 0 | 100 | 100 | 100 s | Lento contra um só alvo |
| Dano contínuo | 0 | 90 | 100 | 30 s | Precisa de tempo |
| Roubo de vida | 0 | 95 | 100 | 28 s | Agora tem teto |
| Sobrevivência | 70 | 45 | 100 | 50 s | Luta longa no meio |
| Explosões elementais | 65 | 100 | 100 | 29 s | Alcance |
| Combinação de elementos | 60 | 75 | 100 | 40 s | Montagem |
| Armas pesadas | 70 | 90 | 100 | 30 s | Precisa chegar perto |
| Longo alcance | 0 | 15 | 100 | 63 s | O mais frágil até o meio do jogo |

"Início" é um Tear quase vazio e sem relíquias, mais fraco que o de uma partida real.

## 12. Pendências
1. Gente jogando: três a cinco pessoas por herói já mostram se a curva se sente justa.
2. Longo alcance vence pouco no meio do jogo (15 %). O robô não mantém distância; não mexi sem ver uma pessoa jogar.
3. Ruínas e Vazio na Travessia ainda custam menos vida que os três primeiros andares.
4. Tudo que se compra com Ecos fica pago após 17 vitórias (57 min de robô); a meta do projeto era de 25 a 40.
5. Dá para chegar ao último portal sem ter achado uma arma. Sugestão: a primeira peça de um perfil novo ser sempre uma
   arma. Muda uma chance de recompensa, então espera a sua autorização.
6. As 200 moedas que o Coração dá na chegada não têm onde ser gastas antes do chefe.
7. O baú secreto pode dar sigilo comum num perfil novo (LT-18): depende da sua autorização.

## 13. Recomendações
- Decidir sobre os [Votos](PROPOSTA_VOTOS.md), a dificuldade opcional.
- Rodar `npm run probe:balance -- journey-kaizz` a cada mudança de número e comparar.
- Usar a coleta de playtest que já existe para conferir vitórias, mortes e escolhas com pessoas.

## Critérios de aprovação (§19)
| Critério | Situação |
|---|---|
| Sistemas auditados | Feito; magias, fusões e armas com medições anteriores |
| Seis heróis viáveis | Feito em simulação |
| Armas competitivas | Feito em simulação (Maestria), sem nova medição |
| Magias úteis e com custo coerente | Parcial: não refeito aqui |
| Combinações elementais relevantes | Parcial: não refeito aqui |
| Escolhas de relíquias, sigilos e equipamento | Feito em simulação |
| Inimigos justos | Feito para avisos e dano; falta sentir com pessoas |
| Curva de chefes coerente | Parcial: Ruínas e Vazio leves na Travessia |
| Economia com decisões | Parcial: sobra metade do ouro na mão do robô |
| Progressão que não trivializa | Feito em simulação |
| Sem brecha crítica conhecida | Feito: nenhuma conhecida em aberto |
| Principais builds testadas | Feito: onze |
| Divertido e responsivo | **Não verificado**: só pessoas podem dizer |

## Notas por sistema
Sem playtest, nenhuma nota passa de 8.

| Sistema | Nota | Por quê |
|---|---|---|
| Heróis | 7,5 | Os seis conseguem terminar tudo; ritmo de Vessa e Brann por conferir |
| Armas | 7 | Medidas antes, não de novo com os chefes atuais |
| Sigilos e fusões | 7 | Medidos no Tear 2.0; não refeitos aqui |
| Relíquias | 7,5 | Nenhuma medida ficou sem efeito; Espelho e Trama ainda são discretos |
| Equipamento | 7 | Bom ganho, mas o Coração depende dele |
| Inimigos comuns | 7 | Nenhum golpe mata de uma vez; nada mudou neles |
| Chefes | 7,5 | A curva sobe nos portais; Ruínas e Vazio leves na Travessia |
| Portais | 8 | Seis heróis medidos do zero ao fim |
| Travessia | 7 | Voltou a ser desafio |
| Economia da partida | 7 | Preços sobem; o robô ainda guarda metade do ouro |
| Progressão permanente | 6,5 | Ajuda sem trivializar, porém acaba cedo |
| Cura e mana | 8 | Teto testado em todas as fontes juntas |
| Dificuldade opcional | – | Não existe; só proposta |
