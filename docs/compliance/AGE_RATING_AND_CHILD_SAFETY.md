# Classificação indicativa e proteção de crianças e adolescentes

Versão 0.1 · 2026-12-24 · Fontes F-xx em [LEGAL_REQUIREMENTS.md](LEGAL_REQUIREMENTS.md#2-fontes-consultadas-em-2026-12-24). **O jogo não tem classificação. Nenhum questionário foi preenchido.**

## 1. Regra brasileira (F-05 e F-25, NV-T)

- Jogo não pode ser vendido sem classificação feita pelo IARC, por análise prévia ou por outro sistema autorizado (art. 43, § 3º).
- Jogo só digital dispensa pedido prévio **se** for autoclassificado pelo IARC ou por outro meio autorizado (art. 45). O MJSP pode revisar por amostragem.
- Exibir símbolo e descritores, inclusive em jogo gratuito (art. 43, § 5º).
- Demonstração: a regra anterior também exigia autoclassificação; a redação atual não foi confirmada.

| Canal | Caminho | Ponto a confirmar |
|---|---|---|
| Steam | O questionário de conteúdo gera a classificação para o Brasil (fonte S-05 em [DISTRIBUTION](DISTRIBUTION_AND_STORE_REQUIREMENTS.md)) | Se o MJSP o reconhece formalmente como "meio autorizado" |
| itch.io | Nenhum documento oficial localizado mostra integração com o IARC | **Pode ser preciso pedir a classificação ao MJSP** |
| Venda própria | O IARC só é acessado por lojas participantes; em princípio, pedido ao MJSP pelo Sistema ClassInd: sem taxa, prazo informado de 30 dias (F-32, F-33) | Procedimento e documentos atuais |

## 2. Conteúdo observado

Base: textos em `src/data` e `src/ui/i18n.ts`, arte em `public/` (heróis, biomas e relíquias vistos em folha de contato). **Não foi feita uma sessão completa de jogo.**

| Tema | Achado |
|---|---|
| Violência | Constante, de fantasia, com magia, contra criaturas e chefes. Câmera isométrica distante. Inimigos se dissolvem ao morrer (`src/render/actorShader.ts:11`); sem desmembramento localizado |
| Sangue | **Tema recorrente:** elemento Sangue; heroína "A Ligadora de Sangue"; "Dízimo de Sangue"; "Barril de Sangue"; "Cão de Sangue"; muros e fonte de sangue; magia paga com vida |
| Medo | Criaturas sombrias, catacumbas, ossos, velas, sinos fúnebres, prisão |
| Autolesão | Pagar com sangue é custo mágico. O guia do projeto proíbe mostrar cortes realistas |
| Religião | Santuários, "oferenda", "dízimo", incensário, auréolas |
| Linguagem, sexo, nudez, drogas, álcool | Nada localizado na busca por termos em inglês e português |
| Jogo de azar | Nenhum. Baús aleatórios e loja com ouro ganho jogando, sem dinheiro real |
| Textos e pranchas "Chronicles" (novos, em desenvolvimento) | **Não analisados** |
| Interatividade | Sem compra, chat, conteúdo de usuário, internet ou localização |

## 3. Expectativa (não é classificação)

Os trechos do guia de 2025 citam "presença de sangue" como critério de 12 anos e só admitem violência fantasiosa em faixas menores sem evidência de sangue ou lesão (F-26, NV-T; guia de audiovisual, cuja aplicação a jogos deve ser confirmada). **Planejar com 12 anos como hipótese**; a faixa real sai do questionário. Responder com exatidão e sem minimizar o sangue. `docs/STEAM_PREP.md` prevê declarar "fantasy violence only", o que parece incompleto.

## 4. ECA Digital

Se a lei alcança um jogo offline sem conta é **questão aberta** ([LEGAL_REQUIREMENTS](LEGAL_REQUIREMENTS.md#32-lei-152112025-f-03-e-decreto-128802026-f-04)). Salvaguardas que o desenho atual já oferece: sem contato com estranhos, compras, publicidade, perfilamento, coleta de dados, notificações ou recompensa por login diário.

Compromissos a manter: nenhuma compra aleatória com dinheiro; nenhuma mecânica de pressão por tempo real; publicidade não dirigida a crianças.

## 5. Pendências

1. Sessão completa gravada de cada bioma e chefe, para responder ao questionário com prova.
2. Questionário respondido pelo proprietário (exige conta na loja).
3. Advogado: ECA Digital e classificação fora do Steam.
4. Símbolo e descritores na página da loja, no trailer e no site.
5. Avaliação escrita do superior interesse (Lei 14.852, art. 15) `[A DEFINIR: responsável]`.
