# Abertura: conceito, storyboard e projeto técnico

## Conceito

**O jogador está do lado de dentro do pano.** A prisão é um tecido, como já é no menu. A abertura é uma única costura: uma agulha entra no
escuro, costura o nome, e o pano se abre pelo mesmo fio. Atrás dele estão os mundos de verdade. Entre um e outro o tecido se dobra (é a Dobra da
história) e abre em outro lugar. No fim ele se recolhe para a esquerda, e o que sobra na tela é o menu.

Não há vídeo, imagem parada nem texto longo: cada plano é o jogo rodando, com câmera própria.

## Storyboard

| Ato | Tempo | Imagem | Som | Texto |
|---|---|---|---|---|
| I. Estúdio | — | **Decisão pendente do proprietário.** O lugar existe na sequência e é pulado enquanto não houver marca | — | — |
| II. O nome | 3,8 s | Pano escuro, luz quente do outro lado. A agulha entra pela esquerda e costura letra por letra | Silêncio, vento, um ponto por letra subindo a escala; na última, o tema do Fio | KAIZZESCAPE |
| III.1 O lugar | 3,8 s | A costura abre. Floresta vista do alto; a câmera desce até Kaizz, pequeno, entrando na arena do toco | Harpa e flauta | "Os mundos foram dobrados numa prisão." |
| III.2 O conflito | 3,8 s | O pano dobra e abre. Cidadela: Kaizz cercado, raios em cadeia | Cordas graves e tambor, sons reais da luta | "Nenhum guardião quis sair." |
| III.3 A ameaça | 4,2 s | Coração da Prisão: a câmera desce da sala inteira até o Manto diante de Kaizz | Vozes e sino, sem melodia | "Um rei vazio guarda a única porta." |
| IV. Chegada | 1,4 s | O pano se fecha com uma última linha e se recolhe até a borda do menu; o Lar aparece aceso | O acorde do Lar entra na música do menu | "Um fogo ficou aceso." |

Total perto de 20 s, mais o tempo de montar cada mundo, que fica escondido pelo pano.

## Identidade visual

- **Letras próprias.** As nove letras deixam de ser Cinzel e passam a ser um desenho do jogo: hastes que afinam como agulha, serifas de corte e
  os dois Z presos pela mesma costura. São traçados em código (`tools/wordmark.mjs`) e usados na carga, na abertura e no menu.
- Paleta do que já existe: pano quase preto, osso nas letras, ciano só no fio.
- "Reduzir clarões": nenhum brilho passa de um pulso lento. "Reduzir movimento" do sistema: câmera parada, cortes por esmaecimento.

## Identidade sonora

O tema do Fio (graus 0 1 4 4 3) foi escrito para abrir o jogo e volta em todos os mundos. Aqui ele é costurado: um ponto por letra. Tudo é tocado
pelos instrumentos sintetizados do próprio jogo. A trilha da abertura tem um canal só dela: ao pular, ele se apaga em menos de meio segundo e só então
entra a música do menu. Um volume novo, **Ambiente**, controla o som de lugar: o fogo e o vento do Lar, e um leito próprio em cada mundo.

## Regras de quem assiste

1. Sequência inteira só na primeira vez de cada perfil. Isso é anotado quando ela **começa**, para que um travamento não a repita.
2. Depois disso, direto ao menu. "Rever a abertura" fica em Configurações, acessibilidade ao lado do aviso.
3. Esc, B ou o botão **Pular** vão ao menu em qualquer ponto. Enter, espaço, A ou o botão **Avançar** vão ao próximo plano.
4. Nenhuma espera passa de 8 s: sem o mundo, ela segue; com erro, vai ao menu.
5. O mundo filmado é de um perfil vazio, descartado no fim. Nada é gravado, contado ou desbloqueado.

## Arquitetura

- `src/data/opening.ts`: roteiro (planos, câmera, textos, tempos, estúdio nulo).
- `src/app/openingFlow.ts`: máquina de estados pura e testada: `studio → title → shot(n) → arrival → done`, cada troca com `closing → loading → playing`.
- `src/app/openingShots.ts`: monta o `World` de cada plano e dá os comandos de Kaizz.
- `src/ui/opening.ts` + `opening.css`: pano, letras, legendas e botões. Os movimentos de cobertura usam só `transform` e `opacity`, que seguem enquanto o
  processador monta o mundo.
- `src/data/openingScore.ts` + `src/audio/openingMusic.ts` e `src/data/ambience.ts` + `src/audio/ambience.ts`: trilha e ambiente.
- `src/app/openingDirector.ts`: põe pano, mundos e música no lugar que a máquina de estados manda.
- `src/app/main.ts` só liga as peças. O menu funciona sem a abertura.

## Critérios de aceite

- [x] A máquina de estados passa por todos os atos, avança, pula de qualquer ponto uma única vez e nunca passa da espera máxima.
- [x] Primeira vez: aviso, abertura, menu. Segunda: menu. Perfil antigo: abre uma vez.
- [x] Rever a abertura volta ao menu com o progresso idêntico, byte a byte.
- [x] Pular não deixa som, tela, mundo nem ouvinte para trás.
- [x] Os vinte cenários do pedido executados no navegador, com o resultado escrito no relatório.
- [x] Chamadas de desenho dentro do teto de cada qualidade em todos os planos.
