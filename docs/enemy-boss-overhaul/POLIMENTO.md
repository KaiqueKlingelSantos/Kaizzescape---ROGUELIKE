# Etapa 7: polimento das lutas

O que sobrou das etapas anteriores, achado em medida e em filme. Medido com `npm run probe:bosses`, dez lutas por chefe.

## 1. A medida estava errada

Três defeitos da sonda, corrigidos antes de mexer em qualquer chefe:

- Atribuía dano pelo valor do golpe. Desde o balanceamento os valores mudam por andar, e quase tudo caía em "outros". Agora usa o golpe que o jogo registra.
- Tratava todo chefe como se estivesse na Travessia. Agora cada um é medido no nível do próprio portal.
- O robô respondia a tudo. Existe agora `KZS_BOSS_ROBOT=person`, que deixa sem resposta um quarto dos avisos (`KZS_BOSS_SLIPS` muda a parte), e `KZS_BOSS_CIRCLES=1`, que anda sempre para o mesmo lado.

Os números de lutas de chefe nos documentos das etapas anteriores usam a sonda antiga: servem para comparar antes e depois lá dentro, não com os daqui.

## 2. Lady Hemora ficava presa no próprio labirinto (KZS-104)

**Defeito:** na fase 3 as passagens em diagonal do labirinto têm 1,4 m; o corpo dela tem 2,2 m. Ela ficava no corredor de fora, dando botes contra o muro. Duas de dez lutas não acabavam em 240 s.

**Regra nova:** sem caminho reto até o jogador por mais de 1 s, ela procura. Anda por onde o corpo cabe e atravessa os muros de sangue, que são dela e caem só onde ela encosta. Enquanto procura não golpeia,
encerra as nove vigílias e a série de botes, e ainda pode chamar os cães.

**Depois:** todas as lutas terminam, em 77 s na média. Presa: 0 a 1 % do tempo. Vida e dano iguais.

## 3. Os três últimos chefes passavam quase metade da luta caídos

**Defeito:** o jogador chega ao fim batendo mais forte, a vida dos chefes foi calculada para isso, o equilíbrio não. Arquivista, Desfiador e Seu Eco passavam 44 a 46 % da luta caídos; os outros cinco, 23 a 30 %.
Um terço dos golpes deles era interrompido. Boa parte do ID-8 ("não ameaçam") vinha daqui, não da mira.

**Testado e descartado:** fazer o equilíbrio de todo chefe crescer com o andar. Consertava os três, mas endurecia os que estavam bem: a Travessia caía de 68 para 50 % de vitórias (compras de costume) e de 90 para 75 % (tudo comprado).

**Feito:** só o equilíbrio dos três. Arquivista 420 → 600, Desfiador 400 → 640, Seu Eco 380 → 610. **Vida e dano não mudaram.**

| | Caído, antes | Caído, depois | Dano por luta, antes | Depois | Duração, antes | Depois |
|---|---|---|---|---|---|---|
| Thornveil | 25 % | 25 % | 56 | 56 | 49 s | 49 s |
| Morvane | 27 % | 27 % | 72 | 72 | 63 s | 63 s |
| Gêmeas de Cera | 30 % | 30 % | 37 | 37 | 28 s | 28 s |
| Lady Hemora | 26 % | 26 % | 103 | 103 | 77 s | 77 s |
| **Arquivista** | 44 % | 27 % | 53 | 86 | 58 s | 64 s |
| **Desfiador** | 46 % | 26 % | 26 | 72 | 65 s | 73 s |
| **Seu Eco** | 46 % | 27 % | 4 | 21 | 47 s | 52 s |
| Soberano Oco | 23 % | 23 % | 107 | 107 | 93 s | 93 s |

Robô com um quarto dos avisos sem resposta. A coluna "antes" já tem a mira nova do §4.

**Efeito na campanha** (40 perfis por herói): vitória de primeira nas Ruínas 98 → 98 % (Kaizz) e 95 → 90 % (Orin); no Vazio 100 → 98 % e 100 → 95 %. Travessia: 91 → 94 % e 94 → 91 % na jornada; 68 → 65 % com as
compras de costume, 90 → 90 % com tudo comprado. Ruínas e Vazio custam mais vida que antes, o que era pendência do balanceamento.

## 4. A mira de quem conhece você

- **Seu Eco** mira onde você vai estar, seguindo o seu jeito de andar no último meio segundo, inclusive a curva. Sabe 60 % na fase 1, 85 % na 2 e tudo na 3; nunca mais de 6 m à frente nem além de um muro.
  Vale para tiros, minas, arma e mãos. O aviso aparece no lugar certo desde o começo: mudar de direção basta.
- **A arma do Eco dá dois golpes**, como a sua. O segundo tem aviso próprio e segue você.
- **O corte do Desfiador** mede a corrida a partir da fase 2. Antes só o segundo da dupla media.

**O que continua fraco:** Seu Eco é o chefe que menos fere. Contra um robô que não responde a **nenhum** aviso ele tira 46 por luta; os outros, de 87 a 374. O golpe da arma quase não acerta quem nunca para de andar
(2 %). Pessoas param mais do que o robô, então não subi o dano sem ver alguém jogar.

## 5. Situação dos dez achados da auditoria

| Achado | Situação | Onde |
|---|---|---|
| ID-1 Quem se afasta não vê metade dos golpes | resolvido, menos um: a Queda de Fios do Manto só sai a menos de 3 m, de propósito. O robô nunca chega lá; colado nele, ela sai 10 vezes por minuto | `probe:bosses` |
| ID-2 Um aviso, um som | resolvido em chefes; comuns por matéria. **Ninguém ouviu** | `threats.test.ts` |
| ID-3 Elite é só número | resolvido: traços próprios | `ELITES.md` |
| ID-4 Escolha por sorteio | resolvido: memória, sequências, resposta ao jogador | especificação de cada um |
| ID-5 Ponto fraco sempre aberto | melhor; cada chefe tem a sua janela | "core open" na sonda |
| ID-6 Quase tudo é círculo | resolvido | matriz da auditoria |
| ID-7 Varredura sem lado | resolvido | `threats.test.ts` |
| ID-8 Finais não ameaçam quem anda de lado | resolvido em Arquivista, Desfiador e Soberano; **parcial em Seu Eco** | §3 e §4 |
| ID-9 Comum sem pose de ataque | resolvido | `creature-poses.test.ts` |
| ID-10 Um final só | resolvido | `defeat.test.ts` |
