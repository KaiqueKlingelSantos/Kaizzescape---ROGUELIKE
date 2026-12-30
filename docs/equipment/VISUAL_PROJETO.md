# Arte dos equipamentos e equipamento visível: diagnóstico e projeto

Pedido "PROJECT ASCENSION — EQUIPMENT ART". Papéis cumpridos em etapas; **nenhum agente paralelo foi executado**.

## 1. Diagnóstico (30/12/2026)
| Parte | Estado | Nota |
|---|---|---|
| Ícones (33) | pintados em Blender/Cycles, um a um, com silhuetas próprias | Bom |
| Modelo no mundo | **uma forma por categoria, recolorida por peça** | Ruim: é o que o pedido proíbe |
| Peças vestidas | capacete, armadura, luvas, botas, amuleto e anel **não aparecem no herói** | Crítico |
| Arma | nas costas; na mão só durante o golpe | Regular |
| Raridade no corpo | não existe | Crítico |
| Inventário | comparação completa; o herói é um retrato que não muda | Regular |
| Equipar | manual, com comparação; atributos na hora; efeito e som curtos | Bom, falta a peça aparecer |

Heróis: arquivos glTF feitos por script no Blender, esqueleto comum (mais ossos próprios), uma malha com paleta, 3 500 a 4 100
triângulos em jogo. Tomadas existentes: mãos, cabeça, costas, cintura. Equipar é **manual** e continua assim.

## 2. Solução
1. **Modelo = pintura.** As cenas que pintam os ícones são modelos completos. Elas passam a gerar também o modelo do jogo: malha
   reduzida, cor e sombra de contato gravadas nos vértices. Cada peça fica com a própria silhueta, igual à do ícone.
2. **Peças vestidas sob medida.** Para cada herói, a base da peça é tirada da superfície do próprio corpo (com os mesmos pesos do
   esqueleto) e afastada alguns milímetros; os ornamentos vão por cima, presos ao osso certo. A peça acompanha todas as animações e
   respeita cada corpo, inclusive o manto da Ilunë e o chapéu do Orin.
3. **Uma malha só.** Ao equipar, as peças vestidas são unidas numa malha com o esqueleto do herói: uma chamada de desenho, sem custo
   por quadro. A troca é imediata, com uma varredura curta de luz de 0,35 s.
4. **Raridade no corpo.** Comum: material puro. Incomum: friso. Raro: friso de metal nobre e pedra. Épico: fio mágico discreto.
   Lendário: silhueta própria. Lê-se sem brilho.
5. **Inventário** mostra o herói real vestido, e a peça escolhida antes de confirmar.

## 3. Pontos de ancoragem
`head`, `chest`, `hand_L/R`, `forearm_L/R`, `upperarm_L/R`, `hips`, `shin_L/R`, `foot_L/R`, `socket_back`, `socket_hip`: todos já
existem no esqueleto.

## 4. Orçamento
Modelo no mundo: até 1 800 triângulos. Peça vestida: até 900. Conjunto vestido: até 4 500. Arquivos: até 1,6 MB para o mundo e 1 MB por herói,
carregados com o herói. Sem o arquivo, ficam as formas atuais (mesma regra dos heróis).

## 5. Aceite
Os dez critérios do pedido, com capturas dos seis heróis vestidos, parados, correndo, golpeando e caídos.
