# Auditoria de balanceamento (etapa A)

Escrita antes de qualquer mudança de número. Fonte: código e catálogos do commit `f221bbd` e as simulações de
[BASELINE.md](BASELINE.md). Trabalho feito por um só agente, em etapas que cobrem as dez especialidades do pedido;
nenhum agente paralelo foi usado.

## 1. O que existe de verdade
| Conteúdo | No pedido | No jogo | Observação |
|---|---|---|---|
| Heróis | 6 | 6 | Kaizz, Brann, Vessa, Orin, Sefa, Ilunë |
| Sigilos | 48 | 64 | 48 de saque e 16 fusões |
| Relíquias | 42 | 42 | mais 4 conjuntos de três peças |
| Armas | todas | 18 | 6 classes, 6 lendárias |
| Outros equipamentos | – | 18 | 6 espaços |
| Elementos, reações, sinergias | 10 | 10, 10, 19 | |
| Chefes | 8 | 8 lutas | 6 de mundo, Gêmeas de Cera (secreta) e Seu Eco (fenda) |
| Inimigos comuns | – | 27 | elites são os mesmos com vida ×2,6 e dano ×1,3 |
| Mundos | 6 | 6 | mais o Lar |
| Travessia | 6 andares | 6 andares | |
| Sistema de dificuldade | "se existir" | **não existe** | só a escala por portal ou andar |

## 2. Como os sistemas se ligam
Dano = base do sigilo ou golpe × bônus do Tear × multiplicador do herói × crítico × fraquezas do alvo.
O multiplicador do herói junta melhorias permanentes, equipamento, relíquias, conjuntos e bênçãos. O equipamento soma
suas porcentagens; todo o resto **multiplica** entre si. A cura por roubo de vida sai do dano, então qualquer excesso de
dano vira também excesso de cura. Mana limita quase todo Tear em luta longa: quem só acelera o lançamento não ganha nada.

## 3. Problemas, por gravidade
### Críticos
| # | Problema | Evidência |
|---|---|---|
| C1 | **Cura sem teto.** O limite de 12 por segundo só vale para o golpe da arma. Magia, sangue e relíquias curam sem limite. | Oito relíquias dão de 74 a 366 de vida por segundo; heróis têm perto de 100. Vessa no fim da jornada: 84 por segundo. |
| C2 | **Dificuldade da Travessia cai a cada andar.** Inimigos comuns crescem com o andar; chefes não. | Vida perdida para o chefe, Kaizz sem melhorias: 0,52 → 0,61 → 0,44 → 0,13 → 0,11. Luta: 53 s → 34 s. Nenhuma morte de Kaizz depois do 3º andar. |

### Altos
| # | Problema | Evidência |
|---|---|---|
| A1 | **Multiplicadores de dano se multiplicam.** Coroa, Bigorna, Foco, Balança e dois conjuntos chegam a 3,6×. | Oito relíquias multiplicam o dano por 3,4 a 4,3. As onze builds vencem o 5º chefe em 14 a 66 s perdendo de 0 a 0,10 barra. |
| A2 | **Curva dos portais torta.** O 2º mundo é o mais duro dos cinco primeiros; o 5º é o mais fácil; o Coração é um muro. | Ilunë com as compras usuais: 67, 30, 70, 97, 100 e 27 % de vitórias. |
| A3 | **Comprar tudo quase apaga o risco.** A segunda vida permanente é a maior causa. | De 67/37/30/50/90/3 % para 100/100/93/97/100/60 %. Só a Constelação já dá 100/87/97/100/100/43. |
| A4 | **Ouro sobra.** A renda cresce 25 % por andar; os preços não mudam nunca. | Travessia completa: 3 560 moedas ganhas e 2 580 no bolso no fim. |

### Médios
| # | Problema | Evidência |
|---|---|---|
| M1 | **Relíquias sem valor:** Trama Veloz, Selo do Guardião do Tear (lendária), Pena Sangrenta, Espelho Partido, Fuso e Bateria do Vazio. | Dano entre 0,95 e 1,01 do original, em luta curta e longa: a mana é o limite. |
| M2 | **Raridade da relíquia não muda nada.** Sorteio uniforme e preço único de 140. | `rollRelicChoices` não lê a raridade. |
| M3 | **Conjunto comum mais forte que lendária.** O Tesouro Dourado, de ouro e mana, dá +33 % de dano. | Bigorna Estelar, lendária de chefe: +34 %. |
| M4 | **Coração de Espinhos (lendária) vale zero para quem não usa Natureza.** | 1,00 em todos os Teares medidos. Aceitável como peça de nicho; fica registrado. |
| M5 | Brann e Orin rendem menos na mão do robô. | Brann: 28 % menos dano que Kaizz no mesmo Tear e lutas 60 % mais longas. O robô não usa bem a característica dele. |

### Baixos
- Trilha de recompensas igual com ou sem risco: não há desafios opcionais.
- Vessa contra o Soberano: até 13 minutos de luta na mão do robô, por economia de sangue.
- LT-18: o baú secreto pode dar sigilo comum num perfil novo.

## 4. Procura por quebras (§16 do pedido)
| Busca | Resultado |
|---|---|
| Dano infinito | não encontrado; portão do Tear 2.0 segura reações em cadeia |
| Cura infinita | **encontrada** (C1) |
| Mana infinita | não encontrada: custo mínimo e recarga seguram |
| Multiplicador acumulado errado | **encontrado** (A1) |
| Crítico excessivo | limitado por `STAT_LIMITS` |
| Invulnerabilidade permanente | não: esquiva 0,24 s com recarga 0,9 s; dano recebido nunca abaixo de 35 % |
| Chefe preso ou sem atacar | não em 64 lutas de sonda; maior silêncio 2,0 s |
| Controle neutraliza chefe | não: duração 40 % em chefes e imunidade após congelar |
| Economia sem restrição | **encontrada** (A4) |
| Progressão que trivializa | **encontrada** (A3) |
| Build que dispensa esquiva | **encontrada**, por C1 |

## 5. O que não será mexido
Teares, sinergias e reações foram auditados no Tear 2.0 e seguem dentro dos limites de lá. As armas foram medidas em
`docs/equipment/RELATORIO.md` e nenhuma passa de 2× a mediana. Avisos de ataque já têm mínimo testado.
