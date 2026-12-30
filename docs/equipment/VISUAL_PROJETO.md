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
1. **Modelo = pintura.** As cenas que pintam os ícones são modelos completos. Elas geram também o modelo do jogo que fica no chão, nas
   costas e na mão. Cada peça tem a própria silhueta, igual à do ícone.
2. **Peças vestidas sob medida.** Para cada herói, a peça é esculpida sobre o próprio corpo, com o mesmo processo dos heróis: forma
   alta, relevo gravado numa malha leve, cor, brilho e metal pintados. Os pesos vêm da pele que está embaixo, então a peça acompanha
   todas as animações. O que ela cobre deixa de ser desenhado: o que não existe não atravessa.
3. **Uma malha só.** O que está vestido é unido numa malha com o esqueleto do herói: uma chamada de desenho, sem custo por quadro. A
   troca é imediata, com uma luz que sobe pela peça em 0,45 s.
4. **Raridade no corpo.** Comum: ferro escuro. Incomum: friso de bronze. Raro: friso de prata e pedras. Épico: friso lilás com brilho
   discreto. Lendário: silhueta própria e metal próprio. Lê-se sem brilho.
5. **Inventário** mostra o herói real, vestido, com a arma na mão e com a peça escolhida antes de confirmar. Dá para girá-lo com o
   mouse, com o teclado ou com o controle.

## 3. Pontos de ancoragem
`head`, `chest`, `hand_L/R`, `forearm_L/R`, `upperarm_L/R`, `pelvis`, `shin_L/R`, `foot_L/R`, `socket_back`, `socket_hip`: todos já
existem no esqueleto. O amuleto tem um encaixe para o peito nu e um para cada armadura.

## 4. Orçamento
Modelo no mundo: até 1 800 triângulos. Peça vestida: até 2 100. Conjunto vestido: até 7 200. Arquivo de roupas: até 1,3 MB por herói,
com três imagens comuns às 18 peças (1024, 1024 e 512 pixels). O primeiro projeto previa 900 e 4 500; os heróis esculpidos do pedido V
subiram o padrão, e peças mais simples que o corpo ficavam com cara de protótipo. Só as roupas do herói da partida ficam na memória.
Sem o arquivo, o herói joga com a própria roupa.

## 5. Aceite
Os dez critérios do pedido, com capturas dos seis heróis vestidos, parados, correndo, golpeando e caídos. Resultado: `VISUAL_RELATORIO.md`.
