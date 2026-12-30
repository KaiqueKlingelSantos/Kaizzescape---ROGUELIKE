# Armas e equipamentos: projeto

Escrito antes do código e corrigido depois dele (30/12): o que mudou está marcado. Auditoria: `AUDITORIA.md`. Fonte dos números: `src/data/gear.ts`.

## 1. Quatro camadas que se completam
| Camada | Pergunta que responde | Duração |
|---|---|---|
| **Sigilos** | O que eu lanço? | jornada |
| **Relíquias** | Que regras da jornada mudaram a meu favor? (acumulam) | jornada |
| **Arma** | Como eu golpeio, e como golpe e magia se ajudam? (uma) | permanente |
| **Equipamento** | O que eu troco por quê? (seis espaços) | permanente |

O Tear continua sendo o centro do combate. O golpe de hoje é a base de todas as armas, e o traço de cada herói não muda.

## 2. Itens permanentes
O que se acha é do jogador, na vitória ou na derrota: volta para o **arsenal**, dividido entre os heróis. Cada herói lembra o que
veste. Escolhe-se no Lar; na jornada também se troca pelo que foi achado. Arsenal cheio (60): o excedente vira limalha.

## 3. Armas: seis categorias, seis jeitos de lutar
A sequência de golpes e o golpe carregado de cada uma estão em `MAESTRIA_PROJETO.md`.

| Categoria | Golpe | Regra da categoria |
|---|---|---|
| **Espada** | arco largo, forte, ritmo médio | Lançar uma magia **apronta** a lâmina: o próximo golpe em 2 s causa +50 %. Alternar é a graça |
| **Adagas** | curto, quase dobro da velocidade | Cada acerto seguido no mesmo inimigo soma 5 % de crítico, até 25 % |
| **Cajado** | lento, empurra longe | Golpe que acerta **concentra**: a próxima magia em 3 s causa +15 % |
| **Grimório** | leque estreito, fraco, devolve mais mana | Cada reação elemental devolve 5 de mana |
| **Lança** | linha de 3,8 m que atravessa todos | Quem está na ponta leva +35 %. Distância é tudo |
| **Machado** *(pedido depois)* | lento, largo, o mais pesado | Junta força sem ser interrompido, com 20 % menos dano; +25 % em quem está desequilibrado ou preso |

O machado ficou de fora na primeira versão porque, sem golpes próprios, só repetiria a espada com números maiores. Com sequência,
carga e regra próprias ele passou a ter função: apostar num golpe só. Segurar a tecla de golpe agora **junta força**; não repete.

## 4. Equipamento: seis espaços
Cabeça (mana, crítico) · corpo (vida, defesa) · mãos (velocidade, força) · pés (movimento, esquiva) · amuleto (regeneração) ·
anel (crítico, sinergia). **Toda peça tem uma vantagem principal e uma desvantagem fixa.**

## 5. Raridade
| | Vantagem principal | Propriedades sorteadas | Extra |
|---|---|---|---|
| Comum | ×1 | 0 | |
| Incomum | ×1,2 | 1 | |
| Raro | ×1,4 | 1 | acorda a **virtude** da peça (uma regra) |
| Épico | ×1,6 | 2 | virtude |
| Lendário | própria | 2 | peça com nome próprio e uma regra que muda o jogo |

O sorteio é controlado: cada espaço só recebe propriedades que combinam com ele, sem repetir, dentro de uma faixa curta.
A desvantagem nunca cresce.

## 6. Atributos e limites
Um cálculo só (`attributeSheet`), que também diz a origem de cada parcela. Novos: golpe, magia, velocidade de golpe, defesa,
resistência elemental, regeneração de vida. Defesa com retorno decrescente: `dano × 100 / (100 + defesa)`.

| Atributo | Limite |
|---|---|
| Chance de crítico | 75 % |
| Velocidade de golpe | +60 % |
| Tempo entre magias e recarga do Tear | nunca abaixo de 40 % do normal |
| Custo de mana | nunca abaixo de 55 % |
| Roubo de vida | 15 %; 12 de vida por segundo |
| Defesa | de −40 a 100 (metade do dano) |
| Resistência elemental | 50 % |
| Regeneração de vida | 3 por segundo, só durante uma luta |
| Regeneração de mana | 140 por segundo |
| Dano recebido (tudo junto) | nunca abaixo de 35 % |

Os limites aparecem na tela quando são atingidos.

## 7. De onde vêm
| Fonte | Chance | Raridades |
|---|---|---|
| Baú do tesouro | 35 %, **além** do prêmio de sempre | comum a épico |
| Baú escondido | 100 % | raro ou melhor |
| Elite | 45 % | incomum ou melhor |
| Chefe | sempre: escolha 1 de 2 | raro ou melhor; o chefe do último portal mostra mais lendários |
| Mercador da jornada | 1 peça à venda | sorte da profundidade |
| Inimigo comum | nunca | |

Não se troca de peça no meio de uma luta. O que ficou no chão vai para o arsenal na saída do andar.

Fluxo de acaso próprio (`gear`): sigilos, relíquias e ouro caem exatamente como antes. Cerca de 2 a 3 peças por expedição.

## 8. Forja (Lar)
Entram: **desmontar** (vira limalha), **temperar** (até +3; cada nível +10 % nas vantagens) e **refiar** (sorteia de novo uma
propriedade). Ficam fora: criar (tiraria o valor de achar) e converter (igual a desmontar + refiar). A Mercadora do Lar não vende
itens: loja permanente de itens ao acaso convidaria a comprar e recarregar em vez de jogar.

## 9. Critérios de aceite
1. Sem arma e sem equipamento, o jogo é bit a bit o de antes (teste com a mesma semente).
2. Cada categoria muda alcance, ritmo **e** regra; o desenho do golpe tem o tamanho da área que acerta.
3. Atributos finais vêm de uma função só; a tela mostra parcelas que somam o valor final.
4. Nenhuma combinação passa dos limites, e nenhuma combinação sem equipamento os toca.
5. Trocar e destrocar não muda vida, mana nem estado de efeito a favor do jogador.
6. Todo efeito tem teste; nenhum cria objeto por quadro em combate.
7. Sorteios de sigilos, relíquias e ouro idênticos aos de antes.
8. Distribuição de raridade dentro de ±1 ponto em 100 mil sorteios; nenhum lendário de inimigo comum.
9. Achar um item mostra o que sobe, o que desce, que efeitos entram e saem.
10. Save v5 abre como v6 sem perda; item não duplica nem some ao fechar o jogo em qualquer ponto.
11. Tudo funciona com mouse, teclado e controle, em português e inglês.
12. As cinco montagens de referência existem com itens reais, são medidas e nenhuma passa de 2× a mediana das outras.
13. Nenhum portal exige um item: o piloto automático vence sem arsenal como antes.

## 10. Aparência
A arma aparece na mão durante a jornada e guardada nas costas ou na cintura no Lar (`MAESTRIA_PROJETO.md` §6). As peças vestidas e o
modelo próprio de cada item estão em `VISUAL_PROJETO.md`.
