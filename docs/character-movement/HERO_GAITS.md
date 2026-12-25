# O andar de cada herói

**Estado:** especificação escrita antes do código. O dono aprovou o protótipo do Kaizz em 2026-12-25; este documento leva o padrão aos
outros cinco. As diferenças saem do que já existe no jogo (velocidade, vida, papel, modelo). Nenhum atributo ou habilidade muda.

| Herói | O que o jogo já diz | Como anda | O que se vê |
|---|---|---|---|
| Kaizz | equilibrado, leve, desconfiado | passo curto e rápido | olha muito em volta, corpo assenta depressa |
| Brann | 150 de vida, o mais lento (5,7 m/s), carcereiro em correntes | passo pesado, pés afastados, mais tempo no chão | quadril afunda a cada passo, demora mais a girar, quase não recua quando é atingido |
| Vessa | paga em sangue, vestido longo, postura ereta | passada longa numa linha só, pés quase cruzados | tronco quieto, quadril marcado, saia abre com o joelho |
| Orin | 85 de vida, curvado sobre o livro | passos miúdos e apressados | muitos passos, joelho alto, se ajeita ao menor giro, olha pouco em volta |
| Sefa | flutua; caiu para cima | **não pisa** | as pernas são um pêndulo: ficam para trás na partida, passam à frente na parada, e a inclinação segue a direção real |
| Ilunë | a Primeira Tecelã, vestido até o chão | desliza de propósito, passos baixos sob o vestido | cabeça quase sem subir e descer, giro lento e solene |

## Tecidos e objetos presos ao quadril

Os clipes já traziam a saia, a cauda e o fio posados para as pernas antigas. Com pernas novas eles precisam acompanhar:

- **Painéis** (saia da Vessa e da Ilunë, abas do casaco do Brann, mantos do Orin): cada um gira com a diferença entre a perna do clipe e a
  perna nova. O da frente segue o joelho mais adiantado, o de trás segue o pé mais atrasado, os lados seguem a média.
- **Cauda do vestido:** o primeiro trecho segue a saia, o segundo desfaz o giro para continuar deitado no chão.
- **Fio da Vessa:** vai da agulha ao quadril e do quadril à mão; as duas pontas continuam presas quando o quadril vira.
- **Âncora e pedras da Sefa:** o quadril vira, elas não.

## Peças

- `src/data/gait.ts`: um conjunto de números por herói; `HOVERS` para quem flutua.
- `src/render/heroCloth.ts`: painéis, cauda, fio e objetos que não giram.
- `src/render/heroHover.ts`: as pernas de quem não pisa.

## Critérios de aceite

1. Pé com peso abaixo de 0,3 m/s nos cinco heróis que pisam, em frente, lado, costas e caminhada (esqueleto real).
2. Nenhum joelho invertido, nenhum pé abaixo do chão, tronco na mira.
3. Dois heróis nunca têm os mesmos números de passada, e a ordem de peso se mede: o Brann fica mais tempo no chão que o Kaizz, o Orin dá mais
   passos por metro, a cabeça da Ilunë sobe e desce menos que a de todos.
4. Os joelhos não atravessam o painel da frente da saia mais do que já atravessavam no clipe; as pontas do fio ficam a menos de 1 cm de onde
   se prendem; a âncora da Sefa não gira com o quadril.
5. As pernas da Sefa: a 30, 60 e 144 quadros por segundo, a mesma inclinação (diferença menor que 3°); na parada, passam do ponto e voltam em
   menos de 1,2 s; a altura do voo não muda mais que 5 cm.
6. Clipes de esquiva, morte e cenas iguais aos de antes. Nenhum arquivo de `src/sim` muda.
7. Filmado no jogo antes e depois. A aprovação visual é do dono.
