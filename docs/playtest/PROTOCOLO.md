# Protocolo do playtest

Versão 1 · 2026-12-24 · Para quem organiza. O painel está explicado em [GUIA_DO_PAINEL.md](GUIA_DO_PAINEL.md).

**Este documento não garante conformidade legal.** O texto de consentimento e o tratamento dos dados precisam de revisão de um advogado. Requisitos: [PRIVACY_AND_LGPD.md](../compliance/PRIVACY_AND_LGPD.md), seção 3.

## 1. Quem convidar

De 10 a 20 pessoas, **todas com 18 anos ou mais**. Não convide menores enquanto não houver orientação jurídica: não basta a autorização dos pais por mensagem.

| Grupo | Quem é | Pergunta para classificar |
|---|---|---|
| A | Iniciante | Joga ação poucas vezes ao ano, ou nunca jogou um roguelike |
| B | Intermediário | Já terminou algum jogo de ação e jogou alguns roguelikes |
| C | Experiente | Joga roguelikes com frequência e já venceu partidas em vários |

- Procure um número parecido em cada grupo. Com 5 pessoas por grupo dá para notar problemas graves, não para provar diferenças entre grupos.
- Prefira quem nunca viu o jogo. Amigos próximos tendem a elogiar.
- Misture teclado e mouse com controle.

## 2. Antes da primeira sessão

1. Crie na pasta do projeto o arquivo `.env.playtest.local`, com quem recebe os arquivos, o contato e o prazo de guarda em dias. O Git ignora esse arquivo. Sem ele, a versão de playtest nem é montada.

   ```
   VITE_PLAYTEST_NAME=quem recebe os arquivos
   VITE_PLAYTEST_CONTACT=e-mail ou telefone
   VITE_PLAYTEST_DAYS=90
   ```

2. Defina o prazo de guarda. A proposta é **90 dias após o fim da rodada**; anote a data do descarte.
3. Gere a versão de playtest ([INTEGRATION.md](INTEGRATION.md)). Use sempre a mesma versão dentro de uma rodada.
4. Faça uma sessão de ensaio, exporte e abra no painel. Depois apague esses dados.
5. O link pode levar o grupo: `?grupo=A`, `?grupo=B` ou `?grupo=C`.
6. Não use janela anônima: ao fechar, ela apaga os dados.

**Mesmo computador para várias pessoas:** entre uma e outra, use Configurações → Jogabilidade → **Novo participante**. Isso apaga o progresso do jogo e mostra à nova pessoa o aviso de luzes piscantes e depois o consentimento; só depois do sim ela ganha um código novo. Os dados anteriores continuam guardados.

## 3. Consentimento

O jogo mostra o texto na primeira abertura. Dê tempo para ler e responda às dúvidas. O texto diz:

- o que é e o que não é registrado;
- que os dados ficam no navegador e só saem se a pessoa exportar e entregar;
- quem recebe, para quê, por quanto tempo e com quem falar;
- que é opcional, só para maiores de 18 anos, e que recusar não muda o jogo;
- que **desligar interrompe o registro, mas não apaga**; para apagar existe um botão separado.

Regras para você:

- Não diga que os dados são "anônimos". Diga: *"O arquivo não tem seu nome, só um código. Como você me entrega o arquivo, eu sei que é seu."*
- Quem recusar pode jogar do mesmo jeito. Não insista.
- Não grave voz, tela ou rosto. Isso exigiria outro consentimento.
- Se precisar de uma lista ligando pessoa e código, guarde-a separada dos arquivos, com acesso só seu. O melhor é não criar essa lista.

**Pedido de exclusão:** peça o código (Configurações → Jogabilidade, ou o nome do arquivo). Apague o arquivo da pessoa, suas cópias e os arquivos unificados e planilhas em que ela aparece. Gere os unificados de novo sem ela e confirme à pessoa.

## 4. Roteiro da sessão (cerca de 60 minutos)

Ninguém precisa terminar o jogo. Uma sessão curta e sincera vale mais que uma longa por obrigação.

| Tempo | O que fazer |
|---|---|
| 0–5 min | Boas-vindas, aviso de luzes piscantes (o jogo mostra; dê tempo para ler), consentimento, grupo |
| 5–45 min | Jogo livre, sem ajuda |
| 45–55 min | Questionário |
| 55–60 min | Exportar e entregar o arquivo |

**Diga no começo:**

> "Quem está em teste é o jogo, não você. Se algo estiver confuso, o problema é do jogo. Jogue como jogaria em casa. Pode parar quando quiser. Se puder, vá falando o que está pensando. Eu não vou ajudar durante a partida, porque preciso ver onde o jogo não se explica."

**Não diga:** como jogar, o que é bom ou ruim, "essa parte é difícil", "você quase conseguiu", quanto tempo deveria levar, nem o que você espera descobrir.

**Se a pessoa pedir ajuda:** "O que você tentaria?" Só ajude se ela estiver parada há 5 minutos ou por falha técnica, e anote.

**Intervalo:** pausar ou se afastar não estraga os dados. O tempo parado é separado do tempo de jogo.

## 5. Ficha de observação

Uma por sessão. Escreva o código, não o nome.

| Campo | Anotação |
|---|---|
| Código · grupo · data | |
| Teclado ou controle | |
| O que fez nos 2 primeiros minutos sem ajuda | |
| Momentos em que travou (hora, sala, o que tentou) | |
| Mortes: a pessoa entendeu o motivo? (sim, não, em parte) | |
| Entendeu o Tear sem explicação? | |
| Reações espontâneas (palavras exatas, sem interpretar) | |
| Ajudas dadas | |
| Falhas técnicas | |
| Onde e por que parou | |

## 6. Questionário

Não peça nome, idade exata, saúde nem outro dado pessoal. Responder é opcional.

1. Conte com suas palavras o que você tinha que fazer no jogo.
2. Na sua última derrota, **por que você morreu?**
3. Isso pareceu justo? (1 = nada justo, 5 = totalmente justo)
4. A primeira área ensinou o suficiente? (1 a 5) O que faltou?
5. Qual foi o momento mais frustrante?
6. Qual foi o melhor momento?
7. Que combinação de sigilos você mais gostou? Por quê?
8. As recompensas valeram o esforço? (1 a 5)
9. **Você começaria outra partida agora?** (sim, talvez, não) Por quê?
10. O que você mudaria primeiro?

Compare a resposta 2 com o quadro "O que derruba as pessoas" do painel. Se não combinam, o jogo não está comunicando o perigo.

## 7. Entrega do arquivo

1. A pessoa abre Configurações → Jogabilidade.
2. **Ver o que foi registrado** mostra o conteúdo antes da entrega.
3. **Exportar arquivo do playtest** salva `kaizzescape-playtest-<código>-<data>.json`.
4. Ela entrega o arquivo pelo canal combinado. Prefira um canal privado; não use grupo de mensagens.
5. Ela pode então usar **Apagar dados do playtest**.

O jogo nunca envia nada sozinho. Quem jogar mais dias pode exportar de novo: o painel descarta as repetições.

## 8. Depois da rodada

- Abra os arquivos no painel e siga o [BALANCE_PLAN.md](BALANCE_PLAN.md).
- Junte números, observação e questionário. O número diz onde; a observação e a resposta dizem por quê.
- Não mude o balanceamento no meio de uma rodada.
- No fim do prazo, apague tudo e anote a data do descarte.
