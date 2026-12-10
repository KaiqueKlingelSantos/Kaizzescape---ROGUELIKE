# PROMPT — TELA INICIAL, SELEÇÃO DE HERÓIS EM 3D, REFÚGIO (HUB) E PORTAIS DE BIOMA

## 1. Papel
Você é a equipe de produto, design de sistemas, UI/UX e engenharia de um estúdio independente de referência mundial. Trabalhe como engenheiro sênior:
- verifique antes de mudar;
- escreva a especificação antes do código;
- meça antes de afirmar;
- entregue com evidência.

## 2. Contexto
- **Projeto:** KAIZZESCAPE, roguelike de ação isométrico 3D com criação de magias (Loom). A IP é 100% original. Repositório: `kaizzescape/`.
- **Stack real (não assuma outro):**
  - TypeScript + three.js (WebGL 2) + Vite;
  - testes com Vitest; E2E com Playwright (`npm run e2e`);
  - arte, VFX, ícones e áudio são procedurais, gerados em código. Não há motor de jogo instalado.
- **Leia antes de começar:**
  - `.claude/CLAUDE.md`;
  - `docs/GDD.md`;
  - `docs/specs/CONTENT_EXPANSION.md`;
  - `docs/TECHNICAL_ARCHITECTURE.md`;
  - `docs/ART_BIBLE.md`;
  - `docs/PERFORMANCE_REPORT.md`;
  - `docs/BUG_TRACKER.md`;
  - `docs/ASSET_LICENSES.md`.
- **Skills obrigatórias:**
  - senior-game-developer (Step 0);
  - indie-game-product-manager (spec antes do código);
  - premium-game-ui-ux;
  - procedural-level-design;
  - game-economy-balancing;
  - save-system-engineer;
  - technical-artist-vfx;
  - audio-systems-designer;
  - game-performance-engineer;
  - game-qa-debugging.
- **O que já existe (o ponto de partida; não reescreva do zero):**
  - **Menu principal** (`MainMenu` em `src/ui/menus.ts`): Nova run, Santuário, Coleção, Configurações e Sair. Os testes E2E clicam em `#btn-new-run`.
  - **Seleção de personagem** (`CharacterSelect`, mesmo arquivo):
    - cartões dos 6 heróis em DOM sobre um fundo 3D que mostra um herói por vez (`buildHero` em `src/render/heroes.ts`, enquadramento em `UI_TOKENS.framing.chars`);
    - os heróis bloqueados têm cadeado, e a compra por Ecos funciona;
    - painel com vida, mana, regeneração, velocidade, crítico, slots do Loom, traço e Loom/bolsa iniciais;
    - os testes E2E clicam em `#btn-start-run`.
  - **Heróis** (`src/data/characters.ts`), do mais simples ao mais avançado:
    - Kaizz (padrão);
    - Brann (30 Ecos);
    - Vessa (60 Ecos);
    - Orin (vencer Thornveil);
    - Sefa (vencer o Arquivista);
    - Ilunë (vencer o Soberano Oco).
  - **Metaprogressão** (`src/meta/progression.ts`):
    - moeda permanente Ecos;
    - Constelação (árvore de habilidades);
    - conquistas;
    - `characterUnlocked` e `buyCharacter`;
    - a tela `SanctumScreen` em `src/ui/sanctum.ts`.
  - **A run hoje** (`RUN_PLAN` em `src/data/runPlan.ts`) é uma sequência fixa de 6 andares, um bioma por andar, sem voltar ao menu:
    1. Floresta Esquecida (chefe Thornveil);
    2. Catacumbas Abissais (Morvane);
    3. Cidadela Carmesim (Lady Hemora);
    4. Ruínas Arcanas (Arquivista);
    5. Dimensão do Vazio (Desfiador; tem a fenda secreta do Seu Eco);
    6. Coração da Prisão (Soberano Oco).
  - **Dificuldade:** a escala de inimigos por andar está em `src/data/balance.ts` (`hpPerFloor` e afins), e a tabela de recompensas também varia por andar.
  - **Dentro da run:** lojas (`shopSigil`, `shopRelic`, `shopHeal` em `src/sim/rooms.ts`, preços em `ECONOMY`), Tear de Fusão, santuários e ouro (moeda que só existe na run).
  - **Save** (`src/save/save.ts`): `SAVE_VERSION = 2`, com envelope, checksum e migrações em cadeia. `Profile.history` guarda `RunRecord` (personagem, vitória, andar alcançado e Loom final).
  - **Ferramentas de QA** que precisam continuar funcionando:
    - `?debug=1` com `window.__kzs` (`startRun`, `renderStats`, `renderBudget`, `perfText`);
    - `e2e/capture.mjs`, `e2e/renderstats.mjs --check`, `e2e/uimatrix.mjs` e `e2e/soak.mjs`.

## 3. Objetivo
Criar o fluxo de entrada e o "lar" do jogador entre as expedições:

```
Abertura → Tela de título → Seleção de herói em 3D → Refúgio (hub)
   ↑                                                     │
   │                                         portal do bioma liberado
   │                                                     ▼
   └──── volta ao Refúgio ◄──── vitória (libera o próximo bioma) ou derrota ◄──── andares + chefe do bioma
```

1. **Tela inicial com seleção de herói em 3D:**
   - os 6 heróis aparecem como modelos 3D numa cena própria, com animação de espera e um gesto ao ser escolhido;
   - os bloqueados aparecem visivelmente bloqueados, mostrando a condição e o progresso para liberar;
   - cada herói mostra suas estatísticas lidas dos dados, nunca digitadas à mão.
2. **Refúgio (hub) explorável:** uma cena isométrica 3D com:
   - uma loja;
   - um ferreiro trabalhando na sua cabana;
   - os portais dos biomas;
   - o acesso à Constelação.
3. **Progressão por portais:**
   - só o primeiro bioma começa liberado;
   - vencer o chefe de um bioma libera o portal do próximo, mais difícil;
   - ao terminar o mapa (vitória ou derrota), o jogador volta ao Refúgio.
4. **Sem perder nada do que já funciona:** heróis, desbloqueios, Constelação, Tear de Fusão, fenda secreta do Vazio, saves antigos e ferramentas de QA.

## 4. Regras inegociáveis (legais, éticas e de segurança)

### Legal e propriedade intelectual
- **Hub entre runs é convenção do gênero; a composição concreta não pode ser copiada.** É proibido imitar de forma reconhecível o hub, os personagens, a planta, os nomes, a UI ou a música de qualquer jogo, por exemplo:
  - a casa de Hades;
  - o alojamento de Dead Cells;
  - o saguão de Wizard of Legend;
  - a vila de Magicraft;
  - o hub de Noita.
- O ferreiro, o lojista, a cabana, os portais e o próprio Refúgio precisam de nome, silhueta e história originais, coerentes com a lore do jogo (Tecelões, Tear, prisão-dimensão).
- **Nenhum asset externo sem licença verificada** (modelo, textura, fonte, som, música, shader). A licença precisa permitir uso comercial; prefira CC0, CC-BY, MIT ou OFL.
  - Registre fonte, autor, licença, versão e data em `docs/ASSET_LICENSES.md`.
  - Copie o texto da licença para `public/licenses/`.
  - Na dúvida, gere proceduralmente.
- **IA generativa para assets só com aprovação explícita do dono do projeto**, e com a proveniência documentada.

### Economia justa (produto premium)
- Nenhuma moeda paga, caixa de recompensa, roleta, temporizador de espera ou "oferta por tempo limitado".
- Toda compra mostra o efeito exato e o preço antes de confirmar. Nada de compra aleatória.
- Melhorias permanentes têm teto definido. O jogo precisa continuar vencível com o Kaizz sem nenhuma compra.
- Morrer também rende progresso (hoje já rende Ecos): toda expedição conta.

### Segurança do jogador e acessibilidade
- **Fotossensibilidade:** a abertura de portal, o brilho da forja e a revelação de herói ficam abaixo de 3 flashes por segundo, sem flash vermelho saturado em área grande. "Reduzir flashes" atenua tudo isso.
- **Acessibilidade:**
  - nunca passe informação só por cor; bloqueado, liberado e concluído também têm ícone e texto;
  - contraste WCAG AA;
  - respeite `prefers-reduced-motion` e as opções de shake;
  - texto legível em 1280×800 (Steam Deck).
- **Controle:** tudo funciona com mouse, teclado e gamepad, com foco sempre visível e o "voltar" sempre funcionando. Nenhuma informação fica só no hover.
- **Privacidade:** nenhuma telemetria, analytics ou chamada de rede.

### Processo e honestidade
- Não publique nada e não faça compras sem aprovação explícita.
- Não remova features em silêncio. Se algo mudar de lugar (por exemplo, a Constelação indo para dentro do Refúgio), o caminho antigo continua funcionando ou a mudança é documentada.
- Nada de placeholder entregue como final: todo modelo, som e texto do Refúgio está em qualidade de entrega, ou a fase fica **Parcial**.
- Status sempre como **Feito (com evidência) / Parcial / Não iniciado**. Se algo não puder ser medido no ambiente (FPS em GPU real, revisão de áudio de ouvido), diga isso.

## 5. Decisões de design a fechar na Fase 0
Registre cada decisão na spec com o motivo. Os padrões recomendados abaixo valem se o dono do projeto não decidir outra coisa.

| # | Decisão | Padrão recomendado |
|---|---|---|
| D1 | **O que é uma expedição** | Um portal leva a **um bioma**: os andares do bioma e o chefe. Vitória ou derrota leva de volta ao Refúgio. |
| D2 | **O que persiste entre expedições** | Persistem Ecos, heróis liberados, Constelação, compras da loja, melhorias do ferreiro, biomas concluídos e coleção. A build (Loom, relíquias, ouro) recomeça a cada expedição, como em todo roguelike. |
| D3 | **A run contínua de 6 andares atual** | **Não remover.** Vira o modo "Travessia completa", liberado depois de concluir os 5 biomas e o Coração da Prisão. É a mesma `RUN_PLAN` de hoje. |
| D4 | **Escala de dificuldade** | Cada bioma tem um nível (I a V, mais o Coração) definido em dados. O nível usa a mesma curva de `balance.ts` que o bioma tinha como andar N da run, para o balanceamento atual continuar valendo. A recompensa em Ecos acompanha o nível. |
| D5 | **Coração da Prisão** | Portal final, liberado ao vencer o Vazio. |
| D6 | **Fenda secreta do Vazio (Seu Eco)** | Continua acessível dentro da expedição do Vazio, com as mesmas regras e a mesma condição de abertura. |
| D7 | **Rejogar biomas concluídos** | Permitido. O portal fica marcado como "Concluído", com o melhor tempo. Ecos de primeira vitória só uma vez; nas seguintes, a recompensa normal. |
| D8 | **Onde fica a Constelação** | Uma estação do Refúgio que abre a `SanctumScreen` existente (sem duplicar lógica). O item "Santuário" do menu continua funcionando. |
| D9 | **Trocar de herói** | Na seleção do início e numa estação do Refúgio (por exemplo, um salão dos heróis), sem voltar ao menu. |
| D10 | **Moeda da loja e do ferreiro** | Só Ecos na primeira versão. Materiais de chefe (um por bioma) ficam na lista de corte, para decidir com a skill game-economy-balancing. |

## 6. Plano de trabalho
Faça uma fase por vez, com um commit por fase. Em cada fase:
- rode `npm run typecheck`, `npm test`, `npm run bench` e `npm run build && npm run e2e`;
- mostre capturas de antes e depois.

### Fase 0: auditoria e especificação
- Rode o Step 0 e leia todo o código citado na seção 2.
- Mapeie o fluxo atual de telas (`ScreenStack`, `UiContext.startRun`, `beginSession` em `src/app/main.ts`) e cada teste E2E que depende dele.
- Escreva `docs/specs/HUB_AND_PROGRESSION.md`:
  - problema, proposta e o que entra e o que fica fora;
  - as decisões D1 a D10;
  - o diagrama de fluxo;
  - a tabela de biomas (ordem, requisito, nível, recompensa);
  - o catálogo da loja e do ferreiro, com preços e tetos;
  - o plano de migração do save;
  - os critérios de aceitação de cada fase;
  - riscos e lista de corte.
- Atualize `docs/GDD.md` (loop principal e metaloop) e `docs/ROADMAP.md`.
- Tire as capturas "antes" do menu e da seleção atual com `e2e/capture.mjs`.

### Fase 1: dados, regras e save (simulação, sem visual)
- **Dados novos em `src/data/`**, sem números mágicos no código:
  - a progressão de biomas: ordem, requisito de liberação, nível, multiplicadores e recompensa de primeira vitória;
  - as estações do Refúgio;
  - o catálogo da loja;
  - as melhorias do ferreiro: níveis, custo por nível, efeito como `StatModifier` ou equivalente, e teto.
- **Regras em `src/meta/`**, como funções puras e testáveis:
  - `biomeUnlocked`, `completeBiome`, `nextUnlockedBiome`;
  - `buyHubItem`, `upgradeAtForge`;
  - a montagem dos modificadores iniciais da expedição (Constelação + ferreiro + loja);
  - a geração da expedição a partir de um bioma (um plano de andares parecido com `activeRunPlan`, mas de um bioma só).
- **Save v2 para v3:** migração nova na cadeia existente, com teste de fixture de um save v2 real.
  - Infira os biomas concluídos a partir do que o jogador já fez: `history[].floor`, `victory` e as conquistas de chefe (`ach.warden_slain` etc.).
  - **Ninguém perde acesso a conteúdo que já alcançou.**
  - Valores desconhecidos ou corrompidos caem num padrão seguro, nunca derrubam o jogo.
- **Testes:**
  - ordem de liberação;
  - nada se libera fora da ordem;
  - rejogar não paga a primeira vitória duas vezes;
  - compras com e sem saldo;
  - tetos respeitados;
  - migração v2 para v3;
  - determinismo da expedição para a mesma semente;
  - a fenda do Vazio continua abrindo sob a mesma condição.

### Fase 2: tela de título e seleção de herói em 3D
- **Tela de título:**
  - logo, "pressione qualquer tecla/botão" e música;
  - responde ao primeiro input em menos de 1 s depois de carregar;
  - Continuar, Configurações e Sair continuam acessíveis.
- **Cena de seleção (3D, `src/render/`):**
  - os 6 heróis em pedestais ou num arco, com luz de palco;
  - a câmera desliza até o herói focado (suave; corte seco com `prefers-reduced-motion`);
  - o herói focado faz o gesto de seleção; os outros ficam em espera;
  - reaproveite `buildHero` e os rigs existentes, e libere tudo ao sair com `disposeRig`/`disposeTree` (lição do KZS-032: nada de geometria vazando).
- **Heróis bloqueados:**
  - aparecem como estátua ou silhueta escura com contorno, e não só acinzentados;
  - mostram nome, cadeado (ícone e texto) e a condição: "Desbloqueie por 60 Ecos" ou "Vença Thornveil";
  - mostram o progresso quando houver (Ecos atuais / custo);
  - a compra por Ecos continua funcionando aqui.
- **Painel de estatísticas:**
  - valores numéricos e barras comparativas, normalizadas pelo mínimo e máximo entre os 6 heróis, calculadas dos dados (`CharacterDef.stats`, `loomSlots`);
  - traço, Loom e bolsa iniciais, e um indicador de complexidade (do mais simples ao mais avançado);
  - a barra nunca aparece sem o número.
- **Navegação:**
  - esquerda/direita ou stick troca o herói, confirmar escolhe, voltar retorna ao título;
  - mantenha os ids `#btn-new-run` e `#btn-start-run`, ou atualize todos os testes que os usam no mesmo commit.
- **Validação:**
  - i18n EN e PT em `src/ui/i18n.ts`;
  - `e2e/uimatrix.mjs` passando com a tela nova em todas as resoluções;
  - orçamento de draw calls definido e verificado com `renderstats --check`.

### Fase 3: o Refúgio (cena do hub)
- **Cena isométrica 3D** com a mesma câmera e o mesmo controle de movimento do combate, sem combate e sem perigo:
  - a cabana do ferreiro com forja acesa, bigorna e o ferreiro animado (martelando em loop, reagindo quando o jogador chega perto);
  - a banca da loja com o lojista;
  - a fileira ou o círculo de portais;
  - a estação da Constelação;
  - a estação de troca de herói;
  - um quadro com o histórico de expedições.
- **Portais:** cada um tem quatro estados, sempre com ícone e texto e nunca só cor:
  - Bloqueado (selado, com a condição);
  - Disponível;
  - Novo (recém-liberado, com destaque);
  - Concluído (com o melhor tempo).
  - Cada portal tem a paleta e o som ambiente do seu bioma (`ART_BIBLE` e `BIOMES`) e mostra o nível de dificuldade com número e ícone.
- **Interação:** um aviso de botão contextual ao chegar perto ("Falar com o ferreiro", "Entrar: Catacumbas Abissais · Nível II"); entrar num portal pede confirmação.
- **Arte e desempenho:**
  - siga o `ART_BIBLE` (magia saturada contra mundo escuro e enevoado);
  - props estáticos mesclados ou instanciados;
  - orçamento de draw calls e partículas definido em `src/data/quality.ts` e verificado em todos os presets.
- **Entrar e sair do hub sem vazamento:** use o mesmo padrão de `detach()`/`dispose()` do `WorldView` e acrescente ciclos Refúgio ↔ bioma ao `e2e/soak.mjs`.

### Fase 4: loja e ferreiro
- **Telas:** loja e forja como telas da `ScreenStack`, feitas com os widgets e tokens existentes (`UI_TOKENS`). Cada item mostra:
  - ícone, nome e descrição;
  - o efeito exato antes e depois ("Vida máxima 100 → 110");
  - preço, nível atual e teto;
  - o motivo do bloqueio, quando houver ("Ecos insuficientes", "Nível máximo").
- **Catálogo:** fechado na Fase 0 com a skill game-economy-balancing. Exemplos de categorias:
  - **ferreiro:** reforçar o Loom inicial, melhorar a raridade de um sigilo inicial, carga extra de dash, armadura;
  - **loja:** liberar sigilos e relíquias no conjunto que pode aparecer nas runs, poção inicial, um rerrolar por expedição.
  - Não duplique o que a Constelação já dá: cada fonte de poder tem um papel distinto e escrito na spec.
- **Feedback:** confirmar, cancelar e erro com som e animação; na compra, o ferreiro reage com uma martelada, faíscas dentro do limite de flash e um som.
- **Testes de regra:** economia, tetos e salvamento após cada compra (a compra persiste mesmo se o jogo fechar logo depois).
- **Simulação de economia** (script ou teste): quantas expedições um jogador médio leva para liberar cada bioma e comprar o catálogo todo. O resultado vai para a spec, e o ritmo precisa ser justo.

### Fase 5: portais, expedições e progressão
- **Entrar num portal** inicia a expedição daquele bioma com o herói e os modificadores atuais, reusando `beginSession` e a geração de andares existente.
- **Fim da expedição:**
  - mostra o resumo (a `ResultScreen` existente, adaptada);
  - volta ao Refúgio;
  - se for a primeira vitória, toca a sequência de liberação do próximo portal (pulável, abaixo de 3 flashes por segundo), e o portal novo ganha o estado "Novo".
- **Derrota:** também volta ao Refúgio, com os Ecos ganhos e nenhuma liberação.
- **Modo "Travessia completa"** (D3): liberado ao concluir tudo e jogado com a `RUN_PLAN` atual.
- **Conquistas e heróis por conquista** continuam liberando nas mesmas condições.
- **E2E novo** em `e2e/smoke.mjs`: título → seleção → Refúgio → portal da Floresta → vitória (via `__kzs` de debug) → volta ao Refúgio com o portal das Catacumbas liberado → recarregar a página → progresso mantido.

### Fase 6: áudio, VFX e acabamento
- **Áudio:** sons originais e procedurais, pelo sistema de áudio existente:
  - música do título;
  - ambiente do Refúgio (vento, fogo da forja);
  - marteladas com variação;
  - zumbido de cada portal com a cor sonora do seu bioma;
  - sons de compra, de erro e de liberação de portal.
- **VFX e transições:** faíscas da forja, névoa e brilho dos portais, revelação do herói e a transição Refúgio → bioma (tela de carregamento existente). Todos respeitam "Reduzir flashes" e "Reduzir movimento".
- **Revisão de legibilidade:** capturas em escala de cinza e daltonismo (`e2e/capture.mjs` já gera) do título, da seleção, do Refúgio e de cada estado de portal.

### Fase 7: validação final
- Todos os gates passando:
  - typecheck, testes, bench;
  - build + E2E;
  - `renderstats --check` (seleção, Refúgio e biomas);
  - `uimatrix`;
  - `soak` com ciclos Refúgio ↔ bioma sem crescimento de geometrias nem de programas de shader.
- Folhas de antes e depois em `docs/visual/hub/`.
- Atualize:
  - `ART_BIBLE.md`, `DEVELOPMENT_LOG.md`, `BUG_TRACKER.md`;
  - `PERFORMANCE_REPORT.md`, `ASSET_LICENSES.md`;
  - `GDD.md` e a spec.

## 7. Critérios de aceitação
- [ ] O jogo abre na tela de título e depois na seleção com os 6 heróis em 3D. Só o Kaizz começa liberado num save novo.
- [ ] Cada herói bloqueado mostra a condição e o progresso. A compra por Ecos e a liberação por conquista funcionam.
- [ ] As estatísticas vêm dos dados, com número e barra comparativa, e batem com o que o herói tem em jogo (teste automatizado).
- [ ] O Refúgio é explorável e tem loja, ferreiro animado na cabana, portais, Constelação e troca de herói, em qualidade de entrega.
- [ ] Só o portal da Floresta começa aberto. Cada primeira vitória libera o próximo, na ordem, até o Coração da Prisão.
- [ ] Ao fim de cada expedição, com vitória ou derrota, o jogador volta ao Refúgio, e o progresso persiste depois de recarregar.
- [ ] A dificuldade cresce por nível, definida em dados e coberta por testes.
- [ ] Save v2 migra para v3 sem perda, e nenhum jogador perde conteúdo que já tinha alcançado (teste de fixture).
- [ ] Loja e ferreiro: preços e efeitos visíveis antes da compra, tetos respeitados, nada aleatório e nada pago.
- [ ] Nada foi removido: a run contínua virou o modo "Travessia completa"; a fenda do Vazio, o Tear de Fusão, a Constelação e as ferramentas de QA funcionam.
- [ ] Mouse, teclado e gamepad completos; WCAG AA; nenhuma informação só por cor; abaixo de 3 flashes por segundo; legível em 1280×800.
- [ ] Orçamentos de draw calls da seleção e do Refúgio cumpridos em Baixo, Médio, Alto e Ultra. Soak sem vazamento. FPS em hardware real medido ou marcado como "não medido".
- [ ] Zero assets externos sem licença registrada e zero elementos reconhecíveis de outros jogos.
- [ ] Todos os testes e o E2E passando.

## 8. Forma de trabalhar
- Especificação antes do código. Uma fase por vez, com a menor mudança que resolve.
- Simulação separada da apresentação: regras em `src/meta/` e `src/sim/`, dados em `src/data/`, e a UI só envia comandos e mostra estado.
- Um commit por fase, com mensagem convencional (`feat(hub): ...`, `feat(ui): ...`).
- Mande atualizações curtas de status em português.
- Se um visual piorar a legibilidade ou o desempenho, legibilidade e desempenho vencem. Documente a troca.
- Pare e peça aprovação só para:
  - compras e serviços pagos;
  - publicação externa;
  - ações irreversíveis;
  - compromissos legais;
  - uso de IA generativa ou de asset de terceiros.

## 9. Relatório final (em português)
1. Resumo do que mudou, com capturas de antes e depois (título, seleção, Refúgio, portais em cada estado, loja e ferreiro).
2. Tabela Feito / Parcial / Não iniciado por fase, com evidência (testes, E2E, capturas, números).
3. Decisões D1 a D10 como ficaram, e o ritmo de economia simulado.
4. Desempenho medido (draw calls por preset, soak) e o que depende de hardware real.
5. Riscos, lista de corte e próximos passos.
