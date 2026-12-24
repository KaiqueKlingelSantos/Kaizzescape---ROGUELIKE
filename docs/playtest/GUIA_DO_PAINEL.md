# Guia do painel

Página do organizador, separada do jogo. Lê os arquivos no seu navegador e não envia nada.

## Abrir

- **Desenvolvimento:** `npm run dev` e abra `http://localhost:5173/playtest.html`.
- **Versão de playtest:** depois da integração, `playtest.html` sai junto do jogo na pasta `dist-playtest`. A versão normal não inclui o painel.

## Carregar dados

1. **Abrir arquivos exportados**: escolha um ou vários `.json`, ou solte-os na página.
2. Sessões feitas no mesmo navegador e endereço aparecem sozinhas. **Reler este navegador** atualiza.
3. Arquivos repetidos não contam duas vezes. Um arquivo com defeito é citado pelo nome.

O painel não guarda os arquivos: ao recarregar a página, abra-os de novo.

![Painel sem dados](painel-vazio-1280.png)

A imagem abaixo usa **dados sintéticos**, inventados para testar o painel. Não são de jogadores.

![DADOS SINTÉTICOS: painel preenchido com números inventados](painel-SINTETICO-1280.png)

## Ler os quadros

| Você vê | Significa |
|---|---|
| **Amostra** | Quantas partidas ou pessoas sustentam o número |
| **Dados insuficientes** | Abaixo do mínimo. Mostra quanto há e quanto falta |
| **Traço claro sobre a barra** | Intervalo de 95 %. Se dois se cruzam, a diferença pode ser acaso |
| **Mediana** | A partida do meio. Uma partida muito longa não a distorce, ao contrário da média |
| **Ver tabela** | Todos os números, inclusive o que não coube no gráfico |

- **Tentativas até vencer:** a média usa só quem venceu. Quem ainda não venceu aparece ao lado. Se menos da metade venceu, o bioma sai do gráfico, porque a média enganaria.
- **Hipóteses de duração:** são palpites iniciais. "Abaixo" ou "acima" quer dizer que o palpite ou o jogo precisa de revisão.
- **O que derruba as pessoas:** o jogo não informa quem lançou um projétil. "Provável" é dedução; "autor desconhecido" é o que não dá para saber.
- **Sigilos e relíquias:** partidas longas vencem mais e juntam mais itens. Vitória alta com um item não prova que ele é forte demais.

## Filtros

Grupo, versão, herói e bioma. Os quadros sobre pessoas (marcos, progresso, tentativas) avisam quando ignoram algum filtro. **Incluir sessões automatizadas** soma robôs e testes e mostra um aviso: não use esses números para falar de jogadores.

## Exportar

- **JSON unificado:** todas as sessões carregadas, para guardar ou reabrir.
- **sessions.csv, runs.csv, rooms.csv:** para planilha. O formato em português usa ponto e vírgula e vírgula decimal.

A exportação ignora os filtros. A coluna `build` separa `human` de `automated`.
