# Morvane, o Sineiro Afogado: especificação

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO (ninguém jogou nem ouviu) · Etapa 3. Base: `FULL_COMBAT_AUDIT.md` §6.2 e a história em `docs/chronicles/LORE_BIBLE.md`.

## 1. A ideia

Morvane tocava o sino do Coro e deu o sinal do fim **um verso cedo demais**. Desde então carrega o sino nas costas para que ele nunca se cale, e procura
o verso que falta. Thornveil é um exame de **lugar**: onde o chão é seguro. Morvane é um exame de **tempo**: quando.

| Fase | O que Morvane quer | O que muda na luta |
|---|---|---|
| 1. O dobre | tocar | frases curtas de dois tipos de toque; o sino voa na corrente |
| 2. A maré | cobrir o silêncio | metade do chão alaga (já existe); a sala ressoa em faixas; frases mais longas |
| 3. O verso que falta | lembrar | o eco repete os impactos (já existe); o Silêncio |

**Regra desta luta:** nenhum golpe novo usa círculo no chão sob o jogador, e nada do sistema visual de Thornveil (raízes, galho, faixas em raio) aparece aqui.

## 2. Os golpes

| Golpe | Tipo | Aviso | Como se lê | Como se evita | Dano | Fases |
|---|---|---|---|---|---|---|
| **O dobre** (refeito) | ondas em frase | 1,0 s | **grave**: uma onda grossa e lenta. **Agudo**: três linhas finas e rápidas. O corpo joga o sino para um lado diferente em cada toque | passar pela brecha; as brechas **andam** sempre para o mesmo lado durante a frase | 14 (igual) | 1 a 3, uma frase por fase |
| **Sino na corrente** (novo) | físico, vai e volta | 1,0 s; 0,9 s na volta | faixa de 11 m; o sino sai das costas, a corrente estica e o segura **antes de tocar o chão**, ele volta pela mesma faixa | sair da faixa e **não voltar para ela** | 20 na ida, 14 na volta | 1 a 3 |
| **Ressonância** (novo) | área alternada | 1,45 s; 1,05 s nas trocas | a sala inteira em faixas paralelas; uma sim, uma não; depois troca | ficar entre as faixas e trocar no compasso | 15 | 2 e 3 |
| Badalo | físico, de perto | 0,75 s | leque | sair do alcance | 20 (igual) | 1 a 3 |
| Queda do sino ×2 | área sob você | 0,9 s | círculo | continuar andando | 18 (igual) | 1 a 3, mais raro |
| Coro dos afogados | invocação | 1,1 s | palmas abertas | derrubar os acendedores | 0 | 2 e 3 |
| Anel de maré | projétil | 0,8 s | encolhe e abre | passar entre as gotas | 9 (igual) | 2 e 3 |
| Eco dos impactos | repetição | 1,0 s | os lugares onde já bateu | lembrar onde foi | 16 (igual) | 3 |
| **O Silêncio** (novo, especial) | ritmo | 2,8 s | Morvane **segura o sino com as mãos**; a música some; todo o chão é avisado menos uma abertura | andar até a abertura e esperar o toque | 24 | 3 |

**As frases.** `g` = grave, `a` = agudo.

| Fase | Frase | Instantes (s) |
|---|---|---|
| 1 | a a g | 0 · 0,5 · 1,1 |
| 2 | a g a a g | 0 · 0,6 · 1,7 · 2,2 · 2,9 |
| 3 | g a · a a g (com uma pausa no meio) | 0 · 1,1 · 2,3 · 2,8 · 3,4 |

Uma onda aguda alcança a grave que saiu antes dela. Quando isso pode acontecer dentro da sala, **as duas abrem no mesmo ângulo**: quem está na brecha de uma
está na da outra. É uma regra do sistema, não um acaso.

**O Silêncio.** O maior medo de Morvane. O aviso já mostra a abertura (52° de 360°). Vem uma única onda, a mais grossa da luta. Depois do toque, Morvane fica
2,2 s de braços abertos com o badalo à mostra: a melhor hora de bater.

## 3. Ponto fraco

O badalo dentro do sino. Aberto no dobre, enquanto o sino está longe na corrente, e do fim do Silêncio até levantar. O badalo de perto deixa de abrir.
Meta: 25 a 40 % da luta (hoje 31 %). A vida **não** muda.

## 4. Decisão

A memória e a preferência por distância feitas para Thornveil valem aqui: o badalo pesa mais de perto; o sino na corrente, de longe.
O primeiro Silêncio vem 4 s depois de a fase 3 começar.

## 5. Imagem

- **Ondas com frequência:** a grossa ondula como água pesada; a aguda são linhas finas. O desenho continua do tamanho exato do golpe.
- **O sino de verdade:** sai das costas (o corpo fica sem ele, com o badalo à mostra), voa e balança preso à corrente até voltar. Nunca encosta no chão, como conta a história.
- **Água em pé:** na ressonância, cristas de água se erguem do chão nas faixas e caem. Gotas saltam da faixa antes de ela subir.
- **Vibração:** a cada toque grave, gotas saltam do chão por onde a onda passa. A câmera não treme mais do que hoje.
- **Fim:** o sino toca uma vez, sozinho, e a água desce.

## 6. Som

O toque grave e o agudo são notas diferentes do mesmo sino. A frase da fase 3 é a da fase 1 com o verso que faltava. No Silêncio, a música baixa quase toda
e volta no toque. Corrente que corre, corrente que estica. **Nenhum som está aprovado até uma pessoa ouvir.**

## 7. Critérios de aceite

1. Para qualquer frase e qualquer distância entre 2 e 14 m do sino, existe um caminho a pé (sem esquiva, à velocidade do herói) que não leva dano.
2. Duas ondas que se cruzam dentro da sala têm a brecha no mesmo ângulo.
3. A faixa da ressonância acerta só dentro do aviso; quem fica parado no meio de uma faixa segura não leva dano no primeiro toque e leva no segundo.
4. O sino volta pela mesma faixa da ida, e uma ida e uma volta acertam no máximo uma vez cada.
5. No Silêncio, a abertura mostrada no aviso é exatamente a da onda.
6. Mudar de fase ou matar o chefe cancela ondas por vir, faixas e o sino em voo.
7. A mesma semente dá a mesma luta. Os Carrilhões comuns não mudam.
8. Chamadas de desenho dentro do limite no Baixo e no Médio.
9. Medição antes e depois com `probe:bosses`.

## 8. Resultado

Imagem: `imagens/morvane-depois.jpg`. Medições: `medicoes/chefes-antes.txt` e `medicoes/morvane-depois.txt`.

| Medida (robô do projeto, **não é uma pessoa**) | Antes | Depois |
|---|---|---|
| Lutas medidas | 6 | 8 |
| Duração da luta | 60 s | 62 s |
| Golpes diferentes usados | 5 | 9 |
| Repete o golpe anterior | 13 % | 3 % |
| O dobre, parte dos ataques | 37 % | 22 % |
| O dobre, dano por luta | 140 | 30 |
| Dano total por luta | 264 | 233 |
| Badalo à mostra | 31 % | 29 % |
| Vida do chefe | igual | igual |

O dobre machuca menos porque agora dá para lê-lo: a brecha aparece no aviso e anda num sentido só. O dano que sobrou vem quase todo do chão alagado
(170 dos 233), onde o robô não evita ficar.

| Critério | Situação | Prova |
|---|---|---|
| 1. Toda frase tem caminho a pé, de 2 a 14 m | cumprido na conta | `morvane.test.ts` |
| 2. Ondas que se cruzam abrem no mesmo ângulo | cumprido | `morvane.test.ts` |
| 3. A ressonância acerta só dentro do aviso; dá para acompanhar a pé | cumprido na simulação | `morvane.test.ts` |
| 4. O sino acerta uma vez na ida e uma na volta | cumprido | `morvane.test.ts` |
| 5. A abertura do Silêncio é a do aviso, e dá para chegar a pé | cumprido | `morvane.test.ts` |
| 6. Fase nova ou morte cancela tudo | cumprido | `morvane.test.ts` |
| 7. Mesma semente, mesma luta; Carrilhões iguais | cumprido | `morvane.test.ts` |
| 8. Limite de desenhos | cumprido: 51 de 180 no Baixo, 68 de 195 no Médio | `renderstats --check` |
| 9. Medição antes e depois | feita | tabela acima |

**O que a medição não resolve.** O robô não escuta e não conta compasso; só uma pessoa diz se a frase se aprende. Ele também quase não chega perto, então o
badalo aparece em 3 % dos ataques. O Silêncio acertou o robô em 0,83 de cada vez: o robô não sabe andar até a abertura.

### Notas

Mesma régua de Thornveil: código, imagens e medições. Nenhuma passa de 8 sem gente jogando.

| Área | Antes | Depois | Por quê |
|---|---|---|---|
| Visual | 7 | 8 | o sino sai do corpo; cada voz tem o seu desenho; a água fica em pé |
| Som | 6 | 7 | duas notas do mesmo sino, a música que some, uma voz por golpe; **ninguém ouviu ainda** |
| Animação | 7,5 | 8 | arremesso, palmas no chão, abraço ao sino e um fim próprio; o sino balança para um lado a cada toque |
| Variedade | 5 | 8 | ondas em frase, ida e volta, faixas alternadas, pausa, eco |
| Sinais | 7 | 8 | a brecha está no aviso; o interior dos avisos de sala inteira ficou mais escuro para não apagar a cena |
| IA | 4 | 6 | não repete, escolhe pela distância; não aprende hábitos do jogador |
| Equilíbrio | 5 | 6 | mesma duração, dano menos concentrado num golpe só; falta gente |
| Diversão | sem dado | sem dado | precisa de jogador |
| Rejogar | 5 | 6 | sentido da frase, eixo das faixas e lado da abertura mudam a cada luta |
| Desempenho | 7 | 7 | dentro do limite; quadros por segundo em máquina real seguem sem medida |
