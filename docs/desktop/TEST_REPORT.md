# Relatório de testes da versão desktop

Data: 24/12/2026. Electron 45.8.2, versão do jogo 0.1.0.

**O executável do Windows nunca foi aberto.** Não há Windows, Wine nem placa de vídeo neste ambiente. Tudo abaixo rodou em Linux, com desenho por software. Isso prova o shell e o jogo dentro dele, e não prova compatibilidade nem desempenho no Windows.

## Os doze testes pedidos

| # | Teste | Resultado no Linux | No Windows |
|---|---|---|---|
| 1 | Abrir e chegar ao menu | Passou | Não testado |
| 2 | Lar, seis biomas, modelos e texturas | Passou, com imagens conferidas | Não testado |
| 3 | Teclado e mouse | Passou (teclas e cliques reais na janela) | Não testado |
| 4 | Controle | Só simulado, na versão web | Não testado |
| 5 | Tela cheia, janela e tamanhos | Passou | Não testado; falta escala de 125 a 200% e dois monitores |
| 6 | Trocar de janela no meio da partida | Passou: o jogo pausa | Não testado |
| 7 | Salvar, fechar e continuar | Passou | Não testado |
| 8 | Queda, processo encerrado e save danificado | Passou | Não testado |
| 9 | Fechar pelo menu, Alt+F4 e botão da janela | Passou nos dois primeiros | Não testado |
| 10 | Sem internet | Passou: nenhum pedido sai do jogo | Não testado |
| 11 | Som | Não avaliado de ouvido | Não testado |
| 12 | Usuário comum, sem administrador | Manifesto conferido | Não testado |

## Verificações automáticas

| O que | Resultado |
|---|---|
| Regras de saves, janela, arquivos e registro (`tests/desktop-shell.test.ts`) | 17 de 17 |
| Janela, teclas, isolamento, queda e reabertura (`--only shell`) | 23 de 23 |
| Saves (`--only saves`) | 9 de 9 |
| Lar e seis biomas (`--only worlds`) | 9 de 9 |
| Pacote Linux final, usado só pelo teclado (`--only package`) | 8 de 8 |
| Conferência do pacote Windows | 12 de 12 |
| Montar duas vezes o mesmo código | Os 25 arquivos saíram idênticos |

Tudo menos a última linha foi repetido em 24/12/2026 com as Crônicas completas (commit `c18e7d1`, cópia limpa do repositório), com o mesmo resultado. Em 25/12/2026, com o aviso de luzes piscantes e os créditos, as partes `shell`, `saves`, `worlds` e `package` passaram de novo (49 verificações, quatro delas novas).

As três primeiras partes dirigem o jogo não empacotado, pela porta de testes. O pacote final recusa essa porta, e isso também é testado.

## Web e desktop, lado a lado

Mesma semente, mesmo tamanho (1024×576). Diferença média por pixel: Floresta 0,33%, Cidadela 0,25%, Vazio 0,53%. Nas imagens, o que muda é só a posição de partículas e plantas em movimento.

## Defeitos achados e corrigidos

| Defeito | Correção |
|---|---|
| **Fechar a janela no meio da partida nem sempre pagava a recompensa** (perdida em 2 de 3 tentativas) | O shell espera o jogo salvar antes de fechar, por até 3 segundos. Depois da correção, 5 de 5 |
| O pacote final aceitava a porta de depuração do Chromium | Recusada no pacote |
| Fechar a janela podia avisar uma página já destruída | Aviso só com a página viva |
| Um processo auxiliar em queda repetida enchia o registro | Linhas repetidas são limitadas |

O primeiro também pode acontecer na versão web ao fechar a aba: ali só o navegador decide quanto tempo dá à página.

## Desempenho

- **FPS:** não medido. Com desenho por software, o número não teria sentido.
- **Memória:** de 700 a 880 MB no protótipo, em Linux com desenho por software. Não repetido.
- **Vazamentos no desktop:** não medidos em sessão longa. Na versão web, o teste longo do Lar é estável.
- **Disco:** 360 MB instalado.

## Lista para o PC com Windows

Extrair o `.zip` em uma pasta comum e abrir `Kaizzescape.exe`.

1. Abre em tela cheia, sem barra do Windows? Quanto tempo até o menu? Aparece um clarão branco antes da primeira imagem? No Linux, com desenho por software, a janela ficou branca por até 0,3 s. Na primeira vez, o aviso de luzes piscantes vem antes do menu?
2. F11 e Alt+Enter trocam para janela? Em Configurações → Vídeo, os tamanhos funcionam?
3. A imagem fica nítida com escala do Windows em 100, 125, 150 e 200%?
4. Jogar uma expedição da Floresta até o chefe. Há travadas? Anotar placa, resolução e qualidade.
5. Alt+Tab no combate: o jogo pausa? Volta bem? O som para e volta?
6. Controle ligado por cabo e sem fio: mirar, conjurar, menus. Desligar o controle no meio.
7. Fechar com Alt+F4 no meio de uma partida. Ao abrir de novo, a recompensa está lá?
8. Desligar a internet e abrir.
9. Trocar a pasta do jogo por outra cópia. O progresso continua?
10. Deixar aberto por duas horas e ver a memória no Gerenciador de Tarefas.
11. Desligar o PC com o jogo aberto. O save continua inteiro?
12. Repetir em outro PC, de preferência com outra marca de placa e outro Windows (10 e 11).

Anotar versão do Windows, placa, driver, resolução, escala e o arquivo `%APPDATA%\Kaizzescape\logs\game.log`.
