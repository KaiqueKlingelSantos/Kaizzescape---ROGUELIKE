# Animação dos itens

Sequência: aparece, espalha, cai, bate, quica, assenta, espera, é puxado, é absorvido, a interface responde. Números em `PICKUPS` (`src/data/balance.ts`).

| | Ouro | Cura | Mana | Bênção |
|---|---|---|---|---|
| Queda | gira, bate em 0,34 s, quica duas vezes | cai de pé, um quique macio (0,40 s) | flutua, não bate | sobe e se abre |
| Pode ser puxado em | 0,65 s | 0,50 s | 0,45 s | 0,50 s |
| Espera | deitada, um reflexo de vez em quando | paira e balança | paira alto, o fio gira | gira devagar |
| Caminho até o herói | cada moeda pelo seu lado | em arco alto | em espiral | reto |
| Chegada | faíscas; mais numa pilha | pétalas verdes sobem | fio se enrola | anel fecha |
| Interface | contador salta, soma agrupada | número verde e pulso na barra | número azul e pulso na barra | nome e efeito |

**Critérios (todos com teste):** nenhum tipo cai igual a outro; nenhum item some, pula ou atravessa o chão; o desvio lateral é no máximo 0,56 m e zera antes da coleta; tudo que está no chão é desenhado.
