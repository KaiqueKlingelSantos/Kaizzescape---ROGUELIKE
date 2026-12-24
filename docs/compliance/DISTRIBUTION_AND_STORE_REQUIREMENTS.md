# Distribuição e lojas

Versão 0.1 · 2026-12-24. Nenhuma conta criada, taxa paga ou termo aceito. As páginas oficiais **não puderam ser abertas**; os dados vêm de trechos de busca restrita aos domínios das lojas (NV-T). Algumas páginas podem estar desatualizadas: conferir antes de agir.

## 1. Fontes

| ID | Página |
|---|---|
| S-01 | https://partner.steamgames.com/doc/gettingstarted/onboarding |
| S-02 | https://partner.steamgames.com/doc/gettingstarted/appfee |
| S-03 | https://partner.steamgames.com/doc/finance/taxfaq |
| S-04 | https://store.steampowered.com/steam_refunds/ |
| S-05 | https://partner.steamgames.com/doc/gettingstarted/contentsurvey · https://store.steampowered.com/news/group/4145017/view/4183351393029705362 (classificação) |
| S-06 | https://partner.steamgames.com/doc/store/releasing · https://partner.steamgames.com/doc/store/review_process |
| S-07 | https://partner.steamgames.com/doc/store/earlyaccess |
| S-08 | https://partner.steamgames.com/doc/steamhardware/compat |
| S-09 | https://partner.steamgames.com/doc/features/playtest · https://partner.steamgames.com/doc/store/application/demos |
| S-10 | https://itch.io/docs/creators/payments · https://itch.io/docs/legal/terms |
| S-11 | https://itch.io/docs/creators/html5 · https://itch.io/docs/creators/quality-guidelines |
| S-12 | https://store.steampowered.com/news/group/4145017/view/3862463747997849618 (divulgação de IA) |

## 2. Steam

| Tema | Fato (NV-T) |
|---|---|
| Taxa | US$ 100 por produto, não reembolsável; recuperável após US$ 1.000 de receita bruta ajustada (S-02) |
| Cadastro | Dados bancários e fiscais e verificação de identidade. Prazos divergem entre páginas: de 2–7 dias úteis a 30 dias (S-01, S-03) |
| Prazos | 21 dias entre pagar a taxa e lançar; página "Em breve" por 2 semanas; revisão de 1 a 5 dias; enviar com 7 dias úteis de folga (S-01, S-06) |
| Imposto dos EUA | Retenção de 0 % a 30 % sobre renda de origem americana, conforme o formulário fiscal (S-03) |
| Participação da Valve na receita | **Não localizada em fonte oficial.** Consultar o contrato |
| Reembolso | [CONSUMER_RIGHTS_AND_SALES](CONSUMER_RIGHTS_AND_SALES.md#2-reembolso-por-canal) |
| Conteúdo | Questionário obrigatório; gera classificação para o Brasil e a Alemanha; a Indonésia também exige (S-05) |
| Playtest | App gratuito separado, que não pode ser vendido (S-09) |
| Steam Deck | Texto nunca abaixo de 9 px a 1280×800; 30 fps a 800p; todo o conteúdo acessível no controle padrão (S-08) |

### Divulgação de IA

O questionário pergunta sobre IA em conteúdo **que vai com o jogo e é consumido pelo jogador**: arte, som, narrativa, tradução. Ganho de eficiência com ferramentas de desenvolvimento não é o foco. Parte da resposta aparece na página da loja (S-12).

Aplicação: não há IA gerando conteúdo enquanto se joga. Já as artes, os sons e os textos saíram de código e textos escritos com assistente de IA. **Recomendação conservadora: declarar como conteúdo pré-gerado e descrever o processo com exatidão.** Omitir arrisca recusa e acusação de publicidade enganosa. Rascunho para revisão do proprietário:

> *"Um assistente de IA (Claude) foi usado, sob direção humana, para escrever código, os scripts que geram a arte 3D, as ilustrações e o som, e parte dos textos e da tradução. Nenhum gerador de imagens ou de áudio foi usado. O jogo não gera conteúdo por IA enquanto é jogado."*

### O que falta: uma versão web não é uma versão Steam

| Falta | Estado |
|---|---|
| Executável Windows e Linux (Electron é o plano) | Não iniciado |
| `SteamPlatform`: conquistas, nuvem, sobreposição | Só existe `NullPlatform` (`src/platform/platform.ts`) |
| Save em arquivo e nuvem | Hoje em `localStorage` |
| Opção "Sair" ligada | `quit = null` (`src/app/main.ts`) |
| Assinatura do executável, avisos de licença do Electron | Não iniciado |
| Testes em GPU real, Steam Deck e controles físicos | Não realizados |
| Arte de loja, trailer, 17 ícones de conquista | Não iniciado |

O checklist técnico está em `docs/STEAM_PREP.md`.

## 3. itch.io

| Tema | Fato (NV-T) |
|---|---|
| Participação | Escolhida pelo vendedor; padrão de 10 %, mais taxas de pagamento (S-10) |
| Pagamento | "Collected by itch.io": a loja é a vendedora e cuida do IVA da UE. "Direct to you": o vendedor responde por contestações e IVA (S-10) |
| Web | ZIP com `index.html`; até 1.000 arquivos, 500 MB no total e 200 MB por arquivo (S-11). O `dist/` atual tem 14 MB |
| IA | Pede marcação correta de conteúdo de IA generativa (S-11) |
| Idade | Integração com IARC não localizada |
| Preço em jogo de navegador | Não confirmado |

Tecnicamente é o canal mais próximo do estado atual, mas a classificação, os termos, o suporte e a questão fiscal continuam necessários.

## 4. Venda própria

Maior margem, maior responsabilidade: Decreto 7.962 completo, nota fiscal, pagamento, LGPD, reembolso, possível guarda de registros e site acessível. **Não recomendada para o primeiro lançamento.**
