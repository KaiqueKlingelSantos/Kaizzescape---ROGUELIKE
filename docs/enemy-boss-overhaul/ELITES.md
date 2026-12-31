# Elites: seis traços que mudam a luta (ENM-3)

**Problema.** Uma elite é o mesmo inimigo com vida ×2,6 e dano ×1,3. Medido antes (300 salas, robô, `tests/elite.probe.test.ts`): a sala de elite leva 6,8 a 15,9 s e tira 1,9 a 9,5 % da vida; as salas comuns levam 6,8 a 13,9 s e tiram 2,1 a 8,8 %. É a mesma sala.

**Proposta.** Toda elite carrega **um** traço, com uma regra que cabe em uma linha. A regra aparece no alto da tela, com o nome, do começo ao fim da luta. Vida, dano, ouro, chance e raridade do prêmio não mudam.

| Traço | O que faz | O que pede ao jogador |
|---|---|---|
| **Último Pavio** `wick` | Quando cai, o chão acende e estoura 1,1 s depois (raio 2,6) | Sair de perto na hora da vitória |
| **Nó Duplo** `knot` | Um nó segura 70 % do dano. Três golpes o desfazem, e a elite cambaleia. Ele volta 8 s depois | Desfazer com golpes rápidos e gastar a magia forte com o nó aberto |
| **Laço** `bond` | Enquanto ela vive, os aliados a até 7 m recebem metade do dano | Derrubá-la primeiro, ou afastar os outros dela |
| **Passo de Costura** `step` | A cada 22 % de vida perdida, marca um lugar e reaparece lá 0,7 s depois | Mirar na marca |
| **Rastro Vivo** `trail` | Deixa nós no caminho por onde anda; cada um estoura 1,2 s depois (raio 1,1) | Não correr atrás pela mesma trilha |
| **Golpe em Eco** `echo` | Cada golpe se repete 0,9 s depois, onde o herói estava (raio 1,5) | Continuar andando depois de se esquivar |

## Regras

1. Todo dano novo é avisado no chão, com o mesmo desenho dos outros avisos, por pelo menos 0,9 s. Nenhum persegue o herói.
2. O traço sai de uma sequência própria da semente (`elite`): a mesma semente dá o mesmo traço e **nada mais muda** no andar.
3. Combinações que não funcionam ficam fora: Nó Duplo em quem já tem escudo, Laço em quem já tece fios, Rastro Vivo e Passo em quem não sai do lugar.
4. O estouro do Último Pavio e os estouros do Rastro Vivo só ferem o herói.
5. Se um traço derruba o herói, a tela de derrota diz o nome dele e a resposta.

## Critérios de aceite

- Um teste por regra (`tests/elite-traits.test.ts`), inclusive os avisos e a sequência da semente.
- Medição do robô antes e depois. Sem meta de dificuldade: o robô não lê a regra.
- Vistos no jogo, com o orçamento de desenho respeitado.
- **Só com pessoas:** quem testa sabe dizer o nome do traço depois de dois encontros.

## Resultado (31/12/2026) — IMPLEMENTADA, AGUARDANDO VALIDAÇÃO

Mesmas 300 salas, mesmo robô, antes e depois. O robô não lê a regra nem reage a ela; os números só dizem que a sala não ficou mais longa nem mais cara.

| Mundo | Duração antes → depois | Vida perdida antes → depois |
|---|---|---|
| Floresta | 6,8 → 7,1 s | 1,9 → 1,9 % |
| Catacumbas | 8,7 → 8,9 s | 9,5 → 9,8 % |
| Cidadela | 12,8 → 12,8 s | 8,7 → 10,2 % |
| Ruínas | 12,6 → 13,0 s | 8,7 → 9,6 % |
| Vazio | 15,9 → 16,1 s | 4,1 → 3,9 % |

Por traço, o que o robô perde: Golpe em Eco 10,8 % · Rastro Vivo 8,1 % · Laço 7,4 % · Nó Duplo 6,2 % · Passo de Costura 3,9 % · Último Pavio 3,6 %.

- **Visto no jogo** (`e2e/elites.mjs`, português em 1280×800; em inglês, 1920×1080, só a verificação automática): os seis traços, com nome, regra e efeito.
- **Marcas no chão:** três arcos que somem um a um (Nó), círculo tracejado e fios até os aliados (Laço), anel duplo (Eco). Os outros mostram a própria regra acontecendo.
- **Descoberto ao ver:** derrubar a elite enquanto ela marca o Passo cancela a troca de lugar. Ficou como regra, com teste.
- **Falta:** pessoas jogando. O critério "sabe dizer o nome depois de dois encontros" não foi testado.
