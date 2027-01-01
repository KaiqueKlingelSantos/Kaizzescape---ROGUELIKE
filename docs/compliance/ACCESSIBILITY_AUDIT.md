# Auditoria de acessibilidade

Versão 0.1 · 2026-12-24 · Leitura de código e testes automatizados existentes. **Nenhuma pessoa com deficiência testou o jogo, e o jogo não foi executado nesta auditoria. As opções feitas depois foram conferidas no navegador (`e2e/access.mjs`).** Base legal: [LEGAL_REQUIREMENTS](LEGAL_REQUIREMENTS.md).

## 1. O que existe no código

| Recurso | Evidência | Limite |
|---|---|---|
| Escala da interface, 80 % a 150 % | `src/ui/menus.ts:353`; piso de 9 px em `src/ui/scale.ts` | Escala tudo; não há tamanho de texto separado |
| Contraste do texto da interface | Teste AA (4,5:1) em `tests/art-direction.test.ts:145` | Cobre as cores definidas, não texto sobre a cena 3D |
| Reduzir clarões | `src/ui/menus.ts:354`; estabiliza pulsos, reduz bloom e suaviza o tremor | **Desligado por padrão** |
| Limite de pulsos | Teste: até 3 Hz; áreas grandes ou vermelhas até 1,5 Hz (`tests/art-direction.test.ts:19`) | Valores definidos. A imagem final em combate foi medida em [FOTOSSENSIBILIDADE](FOTOSSENSIBILIDADE.md) |
| Alertas para daltonismo | Outra cor **e** listras (`src/render/telegraphs.ts`); marcas de borda (`src/ui/styles.css:373`) | Só alertas; elementos e itens não mudam |
| Tremor de tela, 0 a 150 % | `src/ui/menus.ts:341` | — |
| Pausa de impacto, números de dano | `src/ui/menus.ts:342-343` | — |
| Reatribuir teclado e controle | `src/ui/menus.ts:392`, `src/input/input.ts` | Navegação dos menus é fixa (`input.ts:142`) |
| Controle completo e assistência de mira | `src/ui/menus.ts:344` | Só testado com controle virtual |
| Navegação por foco e nomes acessíveis | `role`, `aria-label`, `aria-live` em `src/ui/` | Leitor de tela não testado |
| Movimento reduzido do sistema | `src/ui/styles.css:690`, `src/app/main.ts:941` | Só interface e câmera de menus |
| Volumes separados | mestre, música, efeitos, interface | — |
| Marcas de ameaça fora da tela | `src/ui/threats.ts` (em desenvolvimento) | Não commitado |
| Pausa ao ocultar a página | `src/app/main.ts:199` | — |
| Português e inglês | `src/ui/i18n.ts` | Restam textos em inglês (KZS-016) |

## 2. O que falta

| ID | Prioridade | Falta | Ação |
|---|---|---|---|
| ACC-01 | Alta | Aviso de fotossensibilidade antes de jogar. **Feito em 25/12/2026**; texto sem revisão profissional. Combate medido por programa em 01/01/2027, dentro do limite: [FOTOSSENSIBILIDADE](FOTOSSENSIBILIDADE.md) | REC-07 |
| ACC-02 | Alta | "Reduzir clarões" seguir a preferência do sistema na primeira vez. **Feito**, em perfil novo | REC-08 |
| ACC-03 | Alta | Alternar em vez de segurar o botão de lançar. **Feito em 01/01/2027** ("Lançar com um toque"). Os golpes fortes das armas continuam pedindo segurar | REC-09 |
| ACC-04 | Média | Aviso visual opcional para sons importantes; áudio mono. **Feito em 01/01/2027** ("Escrever sons importantes", 15 sons, com o lado) | REC-09 |
| ACC-05 | Média | Texto maior separado e modo de alto contraste. **Feito em 01/01/2027**; vale para a interface, não para a cena 3D | REC-09 |
| ACC-06 | Média | Opções de dificuldade ou assistência (dano recebido, velocidade) | Decisão de design do proprietário |
| ACC-07 | Baixa | Rótulos das configurações não ligados aos controles. **Feito em 01/01/2027**; sem teste com leitor de tela | REC-10 |
| ACC-08 | Baixa | Reatribuir a navegação dos menus | Avaliar |

O jogo depende de visão e reflexo em tempo real. Isso deve ser dito com honestidade na página, junto com as opções reais.

## 3. Não testado

Leitor de tela; pessoas com baixa visão, daltonismo, surdez, deficiência motora ou cognitiva; ferramenta reconhecida de análise de fotossensibilidade (o que há é uma medição própria, [FOTOSSENSIBILIDADE](FOTOSSENSIBILIDADE.md)); controle físico; Steam Deck; TV à distância.

## 4. Próximo passo

Gravar 10 minutos de combate intenso e passar por análise de fotossensibilidade; depois, sessão com ao menos 3 pessoas com deficiências diferentes, com os cuidados de [PRIVACY](PRIVACY_AND_LGPD.md) (deficiência é dado sensível: não registrar sem necessidade).
