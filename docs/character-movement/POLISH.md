# Polimento do movimento

**Estado:** implementado em 2026-12-26, etapa 7 do pedido. Falta a bateria de testes da etapa 8.

## 1. Movimento entre os passos (CMB-5)

**Problema.** A simulação anda em 60 passos por segundo e o desenho mostra sempre o último passo. Numa tela de 144 Hz há quadros sem passo
nenhum e quadros com um passo inteiro: o corpo anda aos trancos, e o andar novo, que lê a distância percorrida, recebe esses trancos.

**Solução.** O desenho mostra o ponto entre os dois últimos passos que corresponde ao instante do quadro. Vale para herói, inimigos, tiros,
invocações, itens no chão, áreas que se movem, órbitas e ondas.

**Regras**
1. A simulação não muda: as posições são trocadas só enquanto o quadro é montado e voltam exatas em seguida.
2. A mira, o disparo, a esquiva e o dano continuam no passo da simulação. O corpo desenhado fica no máximo um passo (16,7 ms) atrás dela.
3. Teletransporte (mais de 1,5 m num passo) não é suavizado: aparece no destino.
4. Um tiro que acaba de nascer aparece onde nasceu; nunca é desenhado indo para trás.
5. Nada é alocado por quadro em combate.

**Aceite:** a 144 Hz, com velocidade constante, o deslocamento desenhado por quadro varia menos de 10 %. A 60, 90, 144 e 240 Hz a simulação
termina no mesmo estado.

## 2. A queda dos inimigos comuns

**Problema.** Todos morrem igual: em pé, com um empurrão de 25 cm, enquanto se desfazem.

**Solução.** Cada criatura cai do seu jeito, para o lado do golpe que a matou, pelo peso que tem: a leve é arremessada, a pesada tomba devagar,
quem voa despenca, quem é de pano murcha, quem é de pedra vira inteira. O tempo total (0,45 s) não muda, então nenhum corpo fica no caminho.
O dissolver começa mais devagar para a queda ser vista. A regra de morte da simulação não muda.

**Aceite:** nenhuma das 27 quedas igual a outra; o corpo cai para o lado do golpe; nada atravessa o chão mais do que já atravessava; mesmo resultado a 30, 60 e 144 Hz.

## 3. Seguidores iguais em qualquer taxa de quadros

Os amortecedores `min(1, dt·k)` do corpo passam a dar o mesmo resultado em qualquer taxa. A 60 quadros por segundo o valor é idêntico ao de hoje,
que é o que foi aprovado.

## 4. Voadores na altura certa (KZS-095)

A Gárgula e o Pássaro de Papel voavam rente ao chão, a Gárgula com metade do corpo dentro do piso. Os dois subiram 1,1 m, só no desenho: a área
de acerto é a mesma. Um teste agora exige que todo voador das duas famílias fique acima do chão.

## 5. O que foi verificado e o que não foi

- Testes: `tests/step-blend.test.ts` (5) e `tests/creature-fall.test.ts` (6) cobrem os critérios de aceite das seções 1 e 2.
- As 27 mortes foram filmadas e olhadas quadro a quadro; as pesadas foram reguladas duas vezes para a queda aparecer antes de o corpo se desfazer.
- **Não verificado:** tela real de 144 Hz, placa de vídeo real, e a opinião de quem joga. A suavidade foi medida em números, não vista numa tela rápida.
