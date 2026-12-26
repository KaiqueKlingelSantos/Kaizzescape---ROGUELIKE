# Descoberta de segredos: projeto

**Status:** parte 1, as paredes: IMPLEMENTADA, AGUARDANDO VALIDAÇÃO (WI-01 a WI-05 e WI-13 da auditoria). Parte 2, as salas (WI-06, §6): NÃO INICIADA.

Imagens do jogo: `imagens/segredos-paredes-altas.jpg` e `imagens/segredos-paredes-baixas.jpg` (fechada, abrindo, aberta).

## 1. A regra que o jogador aprende

> Se uma parede está diferente das vizinhas, solta poeira fria e assobia de perto, um golpe a abre.

Qualquer golpe, magia, raio ou explosão do herói abre, como hoje. Nenhum elemento é exigido. Nada na tela aponta o lugar.

## 2. O que muda na regra

Quase nada, de propósito.

| | Antes | Agora |
|---|---|---|
| Abrir | Os três blocos viram passagem no passo do golpe | Igual |
| Golpe com a sala em luta | Nada acontece e nada avisa | Continua fechada, mas **soa oca**, treme e solta pó (evento `secretStruck`, no máximo um a cada 0,5 s) |
| Chance, tamanho, lugar e recompensa | – | **Iguais** |
| Gravação | – | **Igual**, versão 5 |

## 3. O que está atrás não aparece

O corredor, a sala, o marco e o baú escondidos só são desenhados depois da abertura. A região é calculada uma vez por andar (`src/world/hidden.ts`): tudo o que se alcança a partir da sala secreta sem atravessar a parede, mais os muros em volta. Ao abrir, ela surge em onda, da parede para dentro. Se o herói já estiver lá dentro por qualquer motivo, ela aparece na hora.

## 4. Uma parede por mundo

| Mundo | Parede | O que a denuncia | Como abre |
|---|---|---|---|
| Floresta | Pedra **seca** presa por raízes mortas | É a única sem musgo; raízes pálidas a agarram | As raízes se soltam e as pedras tombam para os lados |
| Catacumbas | Três lajes de túmulo seladas com cera | Cera fresca escorre das juntas; há uma vela acesa ao pé dela | As lajes caem para trás e viram piso |
| Cidadela | Porta falsa de pedra na muralha | Faltam as ameias; há uma junta reta no meio | Duas folhas giram para dentro |
| Ruínas | Estante num trilho | Trilho de latão no chão; um livro puxado para fora | As três partes afundam, uma após a outra |
| Vazio | Pedras fora do lugar | Não se encostam; luz violeta entre elas | Separam-se e ficam pairando |

- **Altura igual à das vizinhas:** alta ao norte e a oeste, baixa ao sul e a leste, para nunca esconder a luta.
- **Paredes baixas:** a câmera vê o topo delas e não a face da sala. Por isso, ali a pista fica em cima ou um passo à frente: poças de cera, livro com marcador aceso, grampo de ferro sobre a junta, raízes atravessadas.
- **Material igual ao do mundo:** mesma luz, mesma sujeira. Acaba o bloco liso.
- **A fenda de Seu Eco** usa a parede do Vazio e mantém o rasgo violeta.

**Pistas com movimento e som**, só com a sala calma: um grão de poeira fria a cada 0,45 s quando o herói está a menos de 9 blocos; um assobio baixo a cada 4,5 s a menos de 4 blocos.

## 5. A sequência

| Tempo | O que se vê | O que se ouve |
|---|---|---|
| 0 s | A parede treme e as peças se afastam; luz pelas frestas | Batida seca |
| 0,16 s | As peças começam a sair, cada mundo do seu jeito | Pedra, cera, dobradiça, trilho ou vidro |
| 0,2 s em diante | O chão escondido surge em onda, com poeira | – |
| 0,45 s | – | Acorde de descoberta (o que já existia) |
| até 1,2 s | Tudo assentado | – |

O herói pode andar desde o primeiro instante. As pedras não ferem nem bloqueiam. O tremor de câmera é o de hoje.

## 6. Segunda parte: a sala

Temas de sala secreta com composição própria, sobre o marco que cada mundo já tem, sem mudar o que o baú sorteia nem as relíquias amaldiçoadas. Projeto próprio antes do código.

## 7. Critérios de aceite

1. Em 200 sementes por mundo, a região escondida é exatamente o que não se alcança sem abrir a parede, e contém a sala secreta inteira.
2. Nada escondido é desenhado antes da abertura; tudo é desenhado depois.
3. Abrir continua valendo no mesmo passo da simulação, para o jogador e para o bot.
4. Golpe com a sala em luta emite uma resposta, com limite de ritmo, e não abre.
5. Cinco paredes diferentes, nas duas alturas; nenhuma peça para no caminho (faixa central de 2 blocos livre abaixo de 1,6 m).
6. Os andares gerados continuam idênticos.
7. No máximo 1 desenho a mais com a parede à vista; limites Low 180 e Medium 195 mantidos; sem vazamento entre andares.
8. Filmada fechada e abrindo nos cinco mundos, na câmera do jogo.

**Fora do alcance daqui:** saber se as pessoas percebem as pistas, e se os sons são bons. Precisa de gente jogando e ouvindo.
