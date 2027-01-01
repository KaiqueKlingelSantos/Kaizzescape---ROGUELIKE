# Auditoria de segurança

Versão 0.1 · 2026-12-24 · Leitura de código e consultas somente leitura. Nenhum teste ativo contra terceiros. As linhas são da árvore de trabalho desse dia; outros engenheiros a editam. Correções: REC-xx em [RELEASE_COMPLIANCE_CHECKLIST.md](RELEASE_COMPLIANCE_CHECKLIST.md#3-recomendações-técnicas).

## 1. Superfície

Jogo estático, sem servidor, conta, segredo, pagamento ou entrada de outros usuários. O principal bem a proteger é o progresso do jogador e, depois, a conta de publicação e o repositório.

## 2. Achados

| ID | Gravidade | Achado | Local | Ação |
|---|---|---|---|---|
| SEC-01 | Tratada em 01/01/2027. Era: Média (versão web) | Sem Content-Security-Policy | `index.html:3-7`; script embutido na linha 21 | REC-01 |
| SEC-02 | Tratada em 01/01/2027. Era: Baixa | `?debug` liga, no build de produção, bot, invencibilidade e o objeto global `__kzs`. Só afeta o próprio jogador; as conquistas da plataforma são protegidas | `src/app/main.ts:88` (`DEBUG`), `:975` (`__kzs`) | REC-02 |
| SEC-03 | Tratada em 01/01/2027. Era: Baixa (privacidade) | "Apagar progresso" deixa as cópias `.newer` e `.damaged` | `src/save/save.ts:275-278` | REC-03 |
| SEC-04 | Tratada em 01/01/2027. Era: Baixa | O registro de partida copia campos desconhecidos do save (`{ ...v }`) | `src/save/save.ts:341` | REC-04 |
| SEC-05 | Tratada em 01/01/2027. Era: Média (disponibilidade) | Progresso só em `localStorage`, sem exportação | `src/app/main.ts:74-85` | REC-11 |
| SEC-06 | Média (processo) | Sem CI: testes e `npm audit` dependem de alguém lembrar | não há `.github/` | REC-15 |
| SEC-07 | Informativa | A soma do save (FNV-1a) detecta defeito, não fraude. Aceitável: um jogador, sem ranking. Rever se houver placar online | `src/save/save.ts` | Nenhuma agora |
| SEC-08 | Tratada em 24/12/2026 | Versão desktop isolada, sem rede, com CSP e ponte de quatro funções. Faltam assinatura do executável, teste em Windows e revisão externa | `desktop/src/main.ts`, `e2e/desktop.mjs` | REC-16 |

Nenhum achado crítico no estado atual (offline, sem servidor).

## 3. Verificações sem achado

| Verificação | Resultado |
|---|---|
| Injeção de HTML | Nenhum uso de `innerHTML`, `insertAdjacentHTML`, `outerHTML`, `document.write`, `eval` ou `new Function` em `src/`. A interface usa `textContent` e `createElement` (`src/ui/dom.ts`) |
| Save malicioso | Tipos, limites e listas de valores conferidos em `sanitize()`; não há importação de arquivo no jogo |
| Rede e cookies | Ver [PRIVACY](PRIVACY_AND_LGPD.md#1-o-que-o-jogo-faz-com-dados-verificado-no-código) |
| Segredos, árvore atual | Nenhum nome de arquivo suspeito (`.env`, `.pem`, chaves). Um arquivo casou com o padrão genérico, `src/ui/i18n.ts`, que só guarda textos da interface |
| Segredos, histórico (66 commits) | Nenhum arquivo suspeito e nenhum padrão conhecido (GitHub, AWS, Google, Anthropic, chave privada). Busca por padrão não é prova absoluta |
| `npm audit` | 0 vulnerabilidades em 95 pacotes, 2026-12-24 |
| Origem dos pacotes | Todos do registro npm, com hash de integridade |
| Source maps | Desligados no build (`vite.config.ts`) |
| Playtest | Leitor de arquivos aceita só identificadores e números. O exportador neutraliza fórmulas de planilha em CSV (`src/playtest/exporter.ts`). O painel ainda não existia: revisar depois |

## 4. Não verificado

- Assinaturas dos pacotes (`npm audit signatures`): o host do sigstore é bloqueado nesta rede.
- 2FA, regras de branch e acessos do GitHub: só o proprietário vê.
- Teste de intrusão e versão desktop.
