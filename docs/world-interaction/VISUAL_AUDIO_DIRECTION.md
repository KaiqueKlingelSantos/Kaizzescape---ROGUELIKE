# Direção visual e sonora das interações

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO (Fase 8, §13 e §14). Ninguém ouviu os sons ainda.

## 1. Os oito estados, sem depender de cor

| Estado | Parede secreta | Mecanismo | Porta de luta | Altar | Chão perigoso | Vestígio |
|---|---|---|---|---|---|---|
| **Inativo** | – | Rente ao chão, apagado ou parado | – | – | – | A fita some durante a luta |
| **Suspeito** | Obra diferente, poeira fria, assobio | Ciscos iguais aos da parede | – | – | – | Escrita que só surge de perto |
| **Descoberto** | Frestas brilham com magia de luz | Lajes e pedras sobem | – | Forma própria do mundo | Relevo e borda | Fita de livro pendurada |
| **Disponível** | Treme e solta pó ao golpe | Aviso da tecla | Vão livre | Aviso com o preço | Bloco reage ao elemento | Aviso da tecla |
| **Sendo ativado** | Peças se afastam, luz pelas frestas | Chama, sino, peso, laje, pedras em movimento | Fecha em 0,24 s | A gota corre, o lugar responde 0,9 s | Queima, congela, coagula, fixa, fecha | Texto entra |
| **Ativado** | Passagem com destroços | Posição final e fio de luz até a parede | Fechada | Flores, olhos acesos, peso erguido | Tocos, placa, crosta | Fita some |
| **Desativado** | Não abre em luta: soa oca | Volta ao começo com tremor e pó | Abre em 0,56 s | Pago, continua mudado | Racha e volta em 1,5 s | Já lido, sem fita |
| **Destruído** | Pedras tombadas, cacos | – | – | – | – | – (objetos quebráveis têm destroços) |

Imagens: `imagens/segredos-paredes-altas.jpg`, `mecanismos.jpg`, `portas.jpg`, `altares.jpg`, `chao-responde.jpg`, `vestigios.jpg`.

## 2. Regras de leitura

- **O combate manda.** Mecanismos dormem na luta, fitas e ecos somem, e o que está no chão fica rente e abaixo dos avisos de ataque.
- **Nenhuma luz nova permanente.** O brilho existe enquanto algo acontece.
- **Material do mundo.** Musgo e raiz na Floresta, cera e osso nas Catacumbas, ferro na Cidadela, latão e papel nas Ruínas, pedra solta no Vazio.

### A luta cheia

Sete inimigos no meio dos golpes, cinco explosões de elementos diferentes e uma esquiva, no mesmo instante. Os anéis de aviso continuam visíveis por cima de tudo. Foram 124 desenhos na Floresta e 117 no Vazio, em qualidade média (limite 195).

![Luta cheia na Floresta e no Vazio, em quatro instantes](imagens/luta-cheia.jpg)

Na Floresta, no quarto instante, dois anéis e uma faixa se cruzam sobre o herói. Ainda se lê, mas é o limite.

## 3. Um som para cada acontecimento

Tudo é sintetizado no código do jogo: não há arquivo de áudio nem licença de terceiros.

| Acontecimento (§14) | Som | Variações |
|---|---|---|
| Descoberta de passagem | Assobio de ar frio; brilho agudo com magia de luz | 2 |
| Parede sendo atingida | Batida oca | 1, com variação de altura |
| Parede se abrindo | Raízes, laje de cera, dobradiça, trilho, vidro | 5 |
| Alavanca | Dentes do guincho | 1 |
| Placa de pressão | Pedra que afunda | 1 |
| Cristal ativado | Zumbido que cresce no anel do Vazio | 1 |
| Runa ativada | Nota da laje certa; três sinos afinados | 2 |
| Porta | Fecha e abre em cada mundo e na Prisão | 12 |
| Mecanismo falhando | Chama que apaga, sino abafado, dente que solta, pedra que cai | 6 |
| Puzzle concluído | Acorde curto | 1 |
| Evento narrativo | Giz, página, metal, sopro, nota grave | 5 |
| Descoberta excepcional | Acorde de descoberta | 1 |
| Altar que responde | Gota e raiz, água, corrente, pena, pedra | 5 |
| Chão acalmado | Brasa, gelo, coágulo, escrita, pedra que fecha | 5 |
| Ação recusada | Toque seco | 1 |

### O que foi medido

`node e2e/sound-sheet.mjs --out <pasta>` grava os 49 sons do jogo e mede cada um.

- **O assobio da parede estava inaudível:** pico de −49 dB. Agora −31,6 dB.
- **Assobio e brilho ficavam mudos nos primeiros segundos de cada andar.** Corrigido.
- **Repetição:** golpe na parede, parede que cai e portas agora mudam de altura a cada vez, até 4,5 %. O que é afinado não muda.
- **Chama que apaga e pedra que cai** soavam parecidas e baixas. Foram refeitas.
- Nenhum som distorce e nenhum é cópia de outro. As portas de mundos diferentes dividem de propósito a mesma batida grave (semelhança de 0,80 a 0,88): o jogador aprende "fechou" uma vez só.

Medir não é ouvir. Se os sons são bons, só uma pessoa pode dizer.
