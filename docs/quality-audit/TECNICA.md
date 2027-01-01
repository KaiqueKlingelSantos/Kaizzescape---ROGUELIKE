# O6 · Técnica

O que esta etapa mexeu: a espera ao trocar de andar, a primeira partida em máquina fraca ou internet lenta, a sobra de memória em luta e as opções de acessibilidade na primeira abertura. Nada muda nas regras do jogo: 18 lutas de 40 s (seis mundos, três heróis), com os mesmos comandos, terminam idênticas número por número antes e depois.

Tudo aqui foi medido neste ambiente, que desenha sem placa de vídeo. **Os quadros por segundo de uma máquina real continuam sem medição.**

## Montagem do andar (PRF-2, KZS-087)

O jogo parava enquanto montava o cenário do andar novo. Mediana da montagem, em Médio, só o trabalho do processador:

| Mundo | Antes | Depois |
|---|---|---|
| Floresta | 528 ms | 119 ms |
| Catacumbas | 523 ms | 86 ms |
| Cidadela | 513 ms | 82 ms |
| Ruínas | 527 ms | 91 ms |
| Vazio | 552 ms | 111 ms |
| Coração | 96 ms | 14 ms |

Meta: menos de 120 ms de mediana. **Cumprida.** A bateria (`npm run bench`) reprova acima de 300 ms.

O que foi feito:

- **As peças esculpidas são guardadas** (`src/render/kits/shelves.ts`). Muros, pilares e árvores eram esculpidos de novo a cada andar do mesmo mundo. Agora ficam os dois últimos mundos, 3 a 5 MB cada.
- **A primeira escultura começa antes.** Com a tela da Costura aberta, ou quando um chefe cai, o jogo adianta as peças do próximo mundo aos poucos, em até 35 % de cada quadro. Nunca durante o controle do herói.
- **O mapa de luz do chão só olha para os muros próximos** de cada ladrilho. O resultado é byte a byte o mesmo em 24 andares comparados.
- **O aquecimento dos shaders mostra só as criaturas que faltam.** O primeiro andar mostra todas; os seguintes, as poucas que juntas usam todos os programas.

**Limite conhecido:** o primeiro andar de cada mundo ainda custa mais (90 a 340 ms; o primeiríssimo do jogo, cerca de 940 ms), menos o que foi adiantado durante a leitura.

`node e2e/creature-programs.mjs` põe as 37 criaturas em campo, atacando, em três portais seguidos: nenhum programa é compilado com o andar aberto. A verificação achou um engasgo antigo (KZS-100): o primeiro tiro inimigo de cada sessão compilava dois programas no meio da luta. Corrigido.

## Qualidade escolhida para a máquina (PRF-3)

Todo mundo começava em Médio. Agora, num perfil novo, o jogo mede os próprios quadros no menu ou no Lar (`src/app/autoQuality.ts`):

1. Observa Médio por cerca de 3 s. Mediana acima de 20,8 ms por quadro: **Baixa**.
2. Se segura, experimenta Alta **desenhando cada quadro duas vezes**, porque uma luta custa mais que o menu. Mediana até 17,6 ms: **Alta**. Senão, fica em **Média**.
3. Se depois uma luta passar de 25 ms por quadro, desce um degrau, só quando a sala é vencida. Nunca sobe sozinho.

O jogo avisa quando a escolha não é Média, e Configurações › Vídeo mostra "Automática (Baixa)". Escolher um nível à mão desliga a automática. Quem já tinha um perfil fica com a qualidade que usava. Não consulta o nome do navegador nem o da placa.

Os números 20,8, 17,6 e 25 são **hipóteses**: só foram exercitados com tempos simulados e nesta máquina sem placa, que foi corretamente para Baixa. Ultra nunca é escolhida sozinha.

**Limite conhecido:** a escolha vai junto com o save. Num computador mais fraco, o jogo só corrige descendo depois de uma luta pesada; escolher "Automática" de novo refaz a medida.

## Primeira partida sem espera muda (STB-5)

- Os arquivos do herói (cerca de 5 MB com as roupas) são pedidos com o menu já aberto. Antes, só ao apertar Novo Jogo.
- Se ainda faltarem, aparece "Kaizz está a caminho…" com o fio correndo. Medido com os arquivos presos: **122 ms** depois do toque. Meta: 200 ms. **Cumprida.**

## Sobra de memória em luta (PRF-4, KZS-018)

Trinta segundos com 60 inimigos que não morrem:

| | Antes | Depois |
|---|---|---|
| Início da luta | 50 MB | 27 MB |
| Depois de 40 s de aquecimento | 37 MB | 17 MB |

**Medido de novo depois das regras dos inimigos comuns:** 51 a 54 MB no começo, 18 MB aquecido. O começo voltou ao que era antes; o contínuo não mudou (KZS-106).

**Causa achada em 01/01/2027 (KZS-106).** Um número que nasce 0 é guardado como inteiro; na primeira fração, o navegador joga fora o código já otimizado de tudo que lê aquele objeto. As regras novas trouxeram uma dúzia desses campos. Agora cada forma declara quais números aceitam fração antes da primeira luta (`src/core/fractions.ts`), e um teste acusa campo que falte na lista.

A sonda também estava exagerando: ela passa 30 s de jogo em 1 s, e o compilador do navegador, que trabalha em paralelo, não acompanhava. Agora espera por ele, como acontece no jogo. Nessa medida: 27 MB antes das regras, 48 MB com elas, **32 MB agora**. `npm run bench` falha acima de 40 MB, para não voltar a subir sem ninguém ver.

Meta: menos de 10 MB. **Parcial.** O que mais pesava eram números com casas decimais, que o navegador transforma em objeto ao passar por certas funções, e duas buscas da raiz de Thornveil que o navegador compilava e jogava fora sem parar. O resto está espalhado em dezenas de pontos pequenos. Hoje isso dá uma ou duas limpezas de memória a cada 30 s, de 1 a 3 ms cada; continuar custaria legibilidade no código das regras sem ganho que se perceba.

`npm run probe:alloc` agora mede o jogo empacotado, como na build, e diz quem chamou cada função.

## Menos clarões na primeira abertura (ACC-02)

Quem pediu menos movimento ao sistema começa com "Reduzir clarões" ligado. Vale só para um perfil novo; dá para mudar no primeiro aviso e em Configurações.

## Como conferir

```bash
npm run bench
```

```bash
node e2e/first-minute.mjs
```

```bash
node e2e/creature-programs.mjs
```

```bash
node e2e/floor-hitch.mjs
```

```bash
npm run probe:alloc
```
