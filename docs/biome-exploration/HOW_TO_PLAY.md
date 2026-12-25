# Como jogar a nova Floresta

> Para o dono do projeto. Os documentos desta pasta estão em inglês; este está em português porque é para usar.
> A nova Floresta fica **desligada** no jogo normal. Nada muda para quem abre o jogo sem o endereço abaixo.

## Abrir

Na pasta do projeto:

```bash
npm run dev
```

Depois abra no navegador `http://localhost:5173/?debug=1&explore=1` (se o terminal mostrar outra porta, use a que ele mostrar). Entre no portal da Floresta. Os outros cinco biomas continuam iguais.

- O modo `debug=1` mostra um medidor de desempenho no canto. Ele usa o mesmo save desse navegador nesse endereço.
- Para repetir um mapa, acrescente a semente: `&seed=7`.
- Para uma versão com a nova Floresta sempre ligada, a variável `VITE_EXPLORE=1` precisa existir na hora do `npm run build`.

## Sementes para ver cada coisa

O acontecimento está em alguma sala do mapa da Floresta; é preciso andar até ela.

| Semente | O que tem |
|---|---|
| 7 | Uma Lâmpada para a Estrada |
| 3 | Uma Voz que Chama Nomes |
| 4 | Uma Pedra para o Muro |
| 5 | Santuário de Raiz-Sangue |
| 13 | A Porta Segurada (portão de raízes) |

## O que há de novo

- **O caminho se divide e volta a se juntar.** Uma luta pode ser contornada por uma sala ao lado.
- **Contornar custa algo.** Ou a sala ao lado tem a sua própria luta, ou raízes fecham a saída. Elas abrem por 10 % da vida máxima, ou com fogo no Tear, e então a próxima luta tem uma onda a mais.
- **Três acontecimentos novos, mais o santuário.** Todo preço e todo efeito aparecem antes da escolha. "Ir embora" nunca custa nada.
- **O mapa mostra os portões.** Quem pendura a lâmpada vê todas as salas e a costura oculta, se o andar tiver uma.

## O que observar

1. Diante de uma bifurcação, você pensou antes de escolher? Ou uma das direções é sempre a melhor?
2. Você viu que havia uma bifurcação, sem abrir o mapa?
3. 10 % de vida pelo portão: barato, justo ou caro? E a onda a mais?
4. Algum acontecimento você ignoraria sempre?
5. Os textos dão vontade de ler ou de pular?

Se escolher um caminho não for interessante agora, mais salas não resolvem. É por isso que o trabalho para aqui antes das salas especiais.

## O que ainda não existe

As quatro salas especiais (Os Guardados, A Longa Vigília, O Muro Inacabado e O Registro), o segredo das lâmpadas, os sinais no mapa em todos os biomas e as páginas do códice. A lista completa está em `VERTICAL_SLICE_PLAN.md`.

No começo do jogo, *Deixar um sigilo* só aceita sigilos comuns, porque ainda não há sigilos mais raros liberados para oferecer em troca. A Voz promete a melhor raridade que você já liberou, e a tela diz qual é.
