# Portão de lançamento

Versão 0.1 · 2026-12-24 · Status: **NÃO PREPARADO PARA COMERCIALIZAÇÃO**. Um item bloqueador aberto impede vender ou publicar. A categoria "LANÇAMENTO APROVADO" depende de todas as validações assinadas.

## 1. Bloqueadores

| # | Bloqueador | Quem resolve |
|---|---|---|
| B1 | Sem classificação indicativa | Proprietário, advogado |
| B2 | Sem fornecedor definido: pessoa ou empresa, CPF/CNPJ, endereço, contato | Proprietário, contador |
| B3 | Regime tributário e documento fiscal indefinidos | Contador |
| B4 | Marca sem busca nas bases oficiais; vocabulário Weave/Loom/Weaver e semelhança de Vessa sem parecer | Advogado de PI |
| B5 | Autoria com IA sem orientação jurídica e texto de divulgação não aprovado | Advogado de PI, proprietário |
| B6 | Termos, privacidade, suporte, reembolso e validade técnica só em rascunho | Advogado, proprietário |
| B7 | Sem canal de suporte | Proprietário |
| B8 | Sem versão desktop; sem teste em GPU, Steam Deck, controle físico; áudio nunca ouvido por pessoa | Engenharia, proprietário |
| B9 | ~~Sem créditos e licenças no jogo; pacote de arquivo único sem licenças~~ Resolvido em 25/12/2026; falta só o nome do autor nos créditos | Proprietário |
| B10 | Aviso de fotossensibilidade feito em 25/12/2026; clarões do combate medidos por programa em 01/01/2027 ([FOTOSSENSIBILIDADE](FOTOSSENSIBILIDADE.md)). Falta a análise com ferramenta reconhecida e a revisão do texto | Engenharia, profissional de saúde, advogado |
| B11 | Fontes legais não lidas na íntegra | Advogado |

## 2. Checklist

**Antes do playtest com pessoas**
- [ ] PT1–PT9 de [PRIVACY](PRIVACY_AND_LGPD.md#3-gravador-de-playtest-srcplaytest-em-construção)
- [x] Aviso de fotossensibilidade: no jogo, para cada participante novo, antes do pedido de consentimento (25/12/2026). Texto sem revisão profissional

**Antes de criar a página de loja**
- [ ] B2, B4 e B5 resolvidos
- [ ] Contrato da loja lido pelo advogado
- [ ] Textos e imagens fiéis ao jogo; IA declarada

**Antes de vender**
- [ ] B1 a B11 fechados, com nome e data
- [ ] [SECURITY_CHECKLIST](SECURITY_CHECKLIST.md) completo na versão final
- [ ] Matriz sem linha aplicável em NOT IMPLEMENTED, NOT ANALYZED ou BLOCKED (salvo C-27)
- [ ] Reembolso e suporte simulados
- [ ] Autorização escrita do proprietário

## 3. Recomendações técnicas

**Situação em 01/01/2027:** feitas REC-01 a REC-06 e REC-08 a REC-11; REC-07 feita na parte de código, com medição própria do combate e sem revisão profissional; REC-13 em parte; REC-16 feita, menos a assinatura. Abertas: REC-12 (funções de ruído), REC-14 (licença do projeto, depende de você) e REC-15 (testes automáticos no GitHub, depende da sua autorização).

Na auditoria nada foi alterado no código. Linhas da árvore de trabalho de 2026-12-24, às 14h UTC; `src/app/main.ts`, `src/save/save.ts` e `src/ui/styles.css` estão em edição, então procure pelo nome citado se a linha mudou. Ordem: risco para a venda.

| REC | Arquivo:linha | Mudança | Teste |
|---|---|---|---|
| **REC-07** | `src/app/main.ts` (`boot`), `src/ui/i18n.ts` | **Feito em 25/12/2026** ([especificação](../specs/SAFETY_AND_CREDITS.md), `e2e/notices.mjs`). Vídeo do combate medido em 01/01/2027 ([FOTOSSENSIBILIDADE](FOTOSSENSIBILIDADE.md)). Falta a revisão médica e jurídica do texto. Pedido original: aviso de fotossensibilidade na primeira execução, PT e EN, com atalho para "Reduzir clarões" | e2e: perfil novo mostra; perfil existente não. Análise de vídeo de combate |
| **REC-05** | `src/ui/menus.ts:36-43` | **Feito em 25/12/2026** (`src/ui/credits.ts`, `tests/notices.test.ts`). Falta o nome do autor, que o proprietário decide. Pedido original: item "Créditos e licenças", com os textos de `public/licenses/`, disponível offline | e2e com teclado e controle; teste que compara com as dependências de produção |
| **REC-06** | `scripts/build-single.mjs:39-42` | **Feito em 25/12/2026**: os textos vão dentro do jogo e o script recusa um arquivo sem eles. O arquivo antigo em `release/` continua sem os textos e não deve ser distribuído. Pedido original: embutir os 4 textos de licença no HTML único | Falhar se o HTML não contiver os textos MIT e OFL |
| **REC-13** | `docs/ASSET_LICENSES.md:14-30`, `public/licenses/THIRD_PARTY_NOTICES.txt:3-5` | **Em parte:** o aviso de terceiros foi corrigido em 25/12/2026. Informar o uso de IA, no registro e nos créditos, espera a decisão do proprietário (B5). Pedido original: informar que código e scripts foram escritos com assistente de IA; trocar "no AI-generated content" por descrição exata; corrigir "by the game's own source code" | Revisão do proprietário e do advogado |
| **REC-02** | `src/app/main.ts:88` (`const DEBUG`) | **Feito em 01/01/2027**: `npm run build:public` sai sem as ferramentas de teste, e o arquivo único é feito dele. **Publicar só essa versão.** Texto original: **No desktop, já inacessível:** o endereço é fixo e a porta de depuração é recusada. Na web, pendente. Ligar debug só em desenvolvimento ou em build de teste (variável do Vite). Os testes e2e usam `?debug` no build de produção: criar um build próprio para eles | e2e: no build público, `?debug=1` não cria `__kzs` |
| **REC-16** | novo pacote desktop | **Feito em 24/12/2026, menos a assinatura do executável** (`desktop/src/`, `e2e/desktop.mjs`; sem revisão externa e sem teste em Windows). Pedido original: `contextIsolation` e `sandbox` ligados, `nodeIntegration` desligado, bloquear navegação e janelas externas, ponte mínima, CSP, save em arquivo com gravação atômica, avisos de licença, executável assinado | Testes do pacote e revisão de segurança |
| **REC-01** | `index.html:3-7`, `:21` | **Feito em 01/01/2027**: a política vai dentro da página, a mesma lista da versão Windows ([especificação](../specs/PROGRESS_COPY_AND_PAGE_SAFETY.md), `tests/page-policy.test.ts`, `e2e/copy.mjs`). Falta o que só o servidor pode dizer, como proibir molduras. Texto original: **No desktop, feito** (`desktop/src/assets.ts`). Na web, pendente. CSP: `default-src 'self'`; `connect-src` e `img-src` com `blob:`/`data:` conforme o carregador 3D precisar. Mover o script embutido para arquivo ou usar hash. `style` em atributo (`src/ui/menus.ts:382`) exige ajuste ou exceção. O HTML único precisa de política própria | e2e sem violação de CSP no console |
| **REC-11** | `src/save/save.ts`, tela de configurações | **Feito em 01/01/2027** ([especificação](../specs/PROGRESS_COPY_AND_PAGE_SAFETY.md)). No Windows só se traz uma cópia, porque lá o progresso já são arquivos. Texto original: Exportar e importar save, reutilizando `parse()` e `sanitize()`; limite de tamanho; confirmação antes de substituir | Ida e volta; arquivo adulterado, de versão nova e gigante é recusado |
| **REC-03** | `src/save/save.ts:275-278` | **Feito em 01/01/2027** (`tests/progress-copy.test.ts`). O registro de playtest tem botão próprio. Texto original: `reset()` remove também `NEWER_KEY` e `DAMAGED_KEY`; decidir se apaga dados de playtest e dizer isso na confirmação | `tests/meta.test.ts`: após reset, nenhuma chave antiga resta |
| **REC-15** | `.github/workflows/` (novo) | CI: `npm ci`, tipos, testes, build, `npm audit`, busca de segredos | CI falha com vulnerabilidade alta |
| **REC-08** | `src/save/save.ts:87-91`, criação do perfil em `src/app/main.ts` | **Feito**, conferido em `e2e/first-minute.mjs`. Texto original: Perfil novo com `reduceFlashing` ligado se o sistema pedir movimento reduzido | Teste com a preferência simulada; não altera perfis existentes |
| **REC-09** | `src/input/input.ts`, `src/audio/audio.ts:74-86`, `src/ui/menus.ts:352-356` | **Feito em 01/01/2027** ([especificação](../specs/ACCESSIBILITY_OPTIONS.md)). Texto original: Alternar lançamento; áudio mono; texto maior; alto contraste; aviso visual de sons | Unidade por opção e e2e de persistência |
| **REC-04** | `src/save/save.ts:341` | **Feito em 01/01/2027** (`tests/progress-copy.test.ts`). Texto original: Montar o registro só com campos conhecidos | Campo extra no save não sobrevive ao carregamento |
| **REC-10** | `src/ui/menus.ts:365` | **Feito em 01/01/2027** (`e2e/access.mjs`). Texto original: Ligar `label` ao controle (`for`/`aria-labelledby`) | Nome acessível conferido no e2e |
| **REC-12** | `src/dev/relicPaint.ts:28`, `src/dev/brush.ts:19`, `src/render/fxMaterials.ts:17`, `src/render/seamWindow.ts:65`, `src/render/kits/voidRift.ts:42` | Trocar por função de ruído própria e documentada, ou creditar a origem. Mudar os dois primeiros altera as artes geradas | Regerar e comparar imagens |
| **REC-14** | `package.json`, raiz | Após decisão do proprietário: `"license": "UNLICENSED"` e aviso "todos os direitos reservados" com `[A DEFINIR: titular]` | Conferência na versão |
