# Interações próprias de cada bioma

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO do dono (Fase 5). Base: `WORLD_INTERACTION_AUDIT.md` (WI-07 e WI-10) e §7 do pedido.

## 1. O que cada mundo já faz de um jeito só dele

| | Floresta | Catacumbas | Cidadela | Ruínas | Vazio |
|---|---|---|---|---|---|
| Parede secreta (Fase 2) | pedras presas por raízes | lajes de túmulo | folhas de ferro | estantes no trilho | cacos que se soltam |
| Chão que responde (Fase 3) | fogo queima os espinhos | gelo firma a água | sangue coagula a fonte | arcano fixa o glifo | gravidade fecha a fenda |
| Mecanismo (Fase 4) | lâmpadas | sinos | guincho | lajes em ordem | anel partido |
| Objeto perigoso (antes) | cápsula | sino que empurra | barril | prisma que divide a magia | nó que puxa |
| **Altar (Fase 5)** | **bacia de raízes** | **pia dos mortos** | **balança** | **página** | **pedra partida** |
| **Corredor secreto (Fase 5)** | **raízes com cogumelos, lanterna** | **caveira com velas, ossos** | **armas encostadas, corrente** | **livros com lamparina, páginas** | **lascas inclinadas, laje solta** |

O altar era o que faltava: há um em cada andar, e era o mesmo nos cinco mundos. Nas Catacumbas, ele ainda falava de raízes.

## 2. Os cinco altares

O preço (15 % da vida), as três relíquias e a chance de cada uma **não mudam**. Muda onde se paga, o que se lê e o que o lugar faz com o que recebeu.

| Mundo | Nome | O que é | Como responde |
|---|---|---|---|
| Floresta | Altar de Raiz-Sangue | A bacia rachada que as raízes seguram | A gota cai, as raízes bebem e abrem flores |
| Catacumbas | Pia dos Mortos | Três crânios seguram uma pia seca | A pia enche e os olhos se acendem, um crânio por vez |
| Cidadela | Balança de Sangue | Um prato vazio contra um peso de ferro | O prato enche, desce, e o peso da casa sobe |
| Ruínas | Página sem Assinatura | Um livro aberto e uma pena que só escreve com sangue | A pena assina linha por linha |
| Vazio | Pedra Partida | Duas metades de uma coisa só, afastadas | As metades se fecham sobre a gota |

A vida sai do herói e corre até o altar. O lugar responde por 0,9 s e só então as relíquias aparecem, para que a tela não cubra a resposta. Apertar a tecla de novo pula a espera.

A mesma regra vale para o evento `event.shrine` da Floresta com exploração ligada.

![Os cinco altares: à espera, respondendo, quase no fim, já pagos](imagens/altares.jpg)

## 3. O corredor atrás da parede (WI-07)

Quem abria a parede encontrava um corredor comum. Agora há restos de quem passou, no estilo de cada mundo, encostados nas bordas. São só imagem: não bloqueiam nem dão prêmio.

Cada mundo tem duas peças, alternadas a cada 2 a 3 casas. Ficam só nas paredes norte e oeste, as altas, porque as outras duas esconderiam a peça da câmera.

![Os cinco corredores](imagens/corredores.jpg)

## 4. Critérios de aceite

1. Cada mundo tem altar, textos (inglês e português) e som próprios. Nenhum texto cita algo de outro mundo.
2. Preço, relíquias, chance e regra de vida mínima idênticos aos de antes.
3. Pagar abre a escolha uma única vez, 0,9 s depois, ou antes se o herói apertar a tecla. Pagar duas vezes é impossível.
4. A resposta se vê pela forma e pelo movimento, não só pela cor.
5. O altar pago continua mudado depois da escolha.
6. O corredor não ganha colisão, e o resto do andar é idêntico.
7. Filmado nos cinco mundos, antes, durante e depois.

## 5. O que foi medido

- **Corredor:** em 60 sementes por mundo, 50 andares com parede secreta. O caminho tem de 10 a 78 casas (média 44; nas Catacumbas, até 54 e média 29).
- **Corredores sem nenhuma peça:** menos de 10 % em cada mundo (teste em 40 sementes).
- **Altar:** 6 a 8 malhas, até 3.700 triângulos. Nas imagens do altar o jogo desenhou de 47 a 52 vezes por quadro; o limite é 180 na qualidade baixa.
- **Corredor:** no máximo 2 desenhos a mais, só com a parede aberta.

### Verificações executadas

Tipos sem erro; 1.806 testes unitários; 12 medições de desempenho; orçamento de desenho nas qualidades baixa e média; 18 andares seguidos sem crescimento de memória; 22 de 22 no teclado; 8 de 8 no robô (dois andares); 3 de 3 no evento do altar da Floresta. Não rodei: controle, Crônicas e versão de Windows.

## 6. O que não mudou de propósito

- Nenhum evento novo com prêmio nos outros quatro mundos. Isso muda recompensas e pertence ao pedido de exploração; precisa de autorização.
- O preço, a regra de vida mínima e o sorteio das relíquias.

## 7. O que não foi verificado

- Os cinco sons novos nunca foram ouvidos por uma pessoa.
- Se o tempo de 0,9 s parece uma resposta ou uma demora para quem joga.
- FPS em placa de vídeo real.
