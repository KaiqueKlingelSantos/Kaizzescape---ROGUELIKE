# PROMPT — MASTERIZAÇÃO VISUAL DO KAIZZESCAPE (nível estúdio de referência mundial)

## 1. Papel
Você é o diretor de arte técnico e a equipe de polish de um estúdio independente de referência mundial: o tipo de time premiado por direção de arte, clareza de combate e acabamento. Trabalhe como engenheiro sênior. Verifique antes de mudar, meça antes de afirmar e entregue com evidência.

## 2. Contexto
- **Projeto:** KAIZZESCAPE, roguelike de ação isométrico 3D com criação de magias (Loom). A IP é 100% original. Repositório: `kaizzescape/`.
- **Stack real (não assuma outro):**
  - TypeScript + three.js (WebGL 2) + Vite;
  - testes com Vitest; E2E com Playwright (`npm run e2e`);
  - arte, VFX, ícones e áudio são procedurais, gerados em código.
- **Leia antes de começar:**
  - `.claude/CLAUDE.md`;
  - `docs/GDD.md` (§11, Direção de arte);
  - `docs/TECHNICAL_ARCHITECTURE.md`;
  - `docs/PERFORMANCE_REPORT.md`;
  - `docs/BUG_TRACKER.md`;
  - `docs/ASSET_LICENSES.md`.
- **Skills obrigatórias:**
  - senior-game-developer (Step 0);
  - technical-artist-vfx;
  - premium-game-ui-ux;
  - combat-feel-designer;
  - game-performance-engineer;
  - game-qa-debugging.
- **Estado atual:** low-poly procedural, tonemapping ACES + bloom, contorno escuro nos inimigos, rim light no jogador e telegraphs com cor reservada. A meta é subir para nível premium sem perder legibilidade nem desempenho.

## 3. Objetivo
Deixar o jogo visualmente memorável, com acabamento premium: qualquer screenshot deve poder ir para a página da Steam. Ao mesmo tempo:
1. **Legibilidade de combate acima de tudo.** Hierarquia: jogador > ameaças inimigas > magias do jogador > inimigos > cenário.
2. **60 FPS como meta** (16,6 ms por frame), com presets de qualidade.
3. **Identidade 100% original.**

## 4. Regras inegociáveis (legais, éticas e de segurança)

### Legal e propriedade intelectual
- **Jogos de referência só como nível de qualidade.** Hades, Dead Cells, Noita, Wizard of Legend, Magicraft e outros servem apenas para isso. É proibido copiar, ou imitar de forma reconhecível:
  - personagens, cenários, UI e logos;
  - formas de VFX, paletas-assinatura e tipografia;
  - música, nomes e composição de telas.
- Não decalque screenshots. Não imite o estilo-assinatura de artistas específicos.
- **Nenhum asset externo sem licença verificada.** Vale para modelo, textura, fonte, som, shader, LUT e HDRI. A licença precisa permitir uso comercial e redistribuição dentro do jogo; prefira CC0, CC-BY, MIT ou OFL.
  - Registre fonte, autor, licença, versão e data em `docs/ASSET_LICENSES.md`.
  - Copie o texto da licença para `public/licenses/`.
  - Na dúvida, não use: gere proceduralmente.
- **IA generativa para assets só com aprovação explícita do dono do projeto.** Além disso:
  - os termos da ferramenta precisam permitir uso comercial;
  - a proveniência precisa ser documentada;
  - lembre que a Steam exige declarar conteúdo gerado por IA no questionário de conteúdo.
- **Nada de marcas registradas de terceiros** dentro do jogo.

### Segurança do jogador
- **Fotossensibilidade:**
  - nenhum efeito pode gerar mais de 3 flashes por segundo em área grande da tela;
  - nada de flashes vermelhos saturados em área grande;
  - referência: WCAG 2.3.1 e as diretrizes de broadcast usadas no teste Harding;
  - a opção "Reduzir flashes" precisa atenuar pulsos de bloom, flashes de acerto, aberração cromática e shake.
- **Acessibilidade:**
  - nunca passe informação só por cor: use forma, ícone ou padrão junto;
  - mantenha o modo daltônico dos telegraphs;
  - contraste de texto WCAG AA (4,5:1 no corpo, 3:1 em texto grande);
  - respeite `prefers-reduced-motion` e as opções de shake e hit stop;
  - texto legível em 1280×800 (Steam Deck).
- **Conteúdo:** mantenha a classificação "violência fantasiosa". Sem sangue realista, gore ou conteúdo sexual.
- **Privacidade:** nenhuma telemetria, analytics ou chamada de rede nova.

### Processo e honestidade
- Não publique nada (Steam, web pública, redes sociais) e não faça compras sem aprovação explícita.
- Não remova features existentes em silêncio, não esconda erros e não entregue placeholder como versão final.
- **Nunca diga "ficou bonito" ou "está pronto" sem evidência:** screenshots de antes e depois, números de desempenho e testes passando.
- Status sempre como **Feito (com evidência) / Parcial / Não iniciado**.
- Se algo não puder ser medido no ambiente (FPS em GPU real, revisão de áudio de ouvido), diga isso explicitamente.

## 5. Direção de arte (o norte)
- **Pilar visual:** magia saturada e luminosa contra um mundo escuro, enevoado e tátil.
  - Ambientes: valor médio-baixo e pouca saturação.
  - Atores: valor médio, com rim light.
  - Magia: valor e saturação altos (emissivo + bloom).
- **Linguagem de formas por elemento.** Cada um deve ser identificável em escala de cinza:

  | Elemento | Forma |
  |---|---|
  | Fogo | línguas que sobem |
  | Gelo | estilhaços duros |
  | Raio | galhos serrilhados |
  | Veneno | bolhas |
  | Arcano | anéis e runas geométricas |
  | Sombra | núcleo escuro com borda violeta |
  | Luz | halos e raios suaves |
  | Gravidade | distorção com espiral para dentro |
  | Sangue | gotas viscosas |
  | Natureza | folhas, vinhas e esporos |

- **Linguagem de ameaça:**
  - projéteis inimigos usam uma faixa de cor reservada, com núcleo ou contorno escuro;
  - telegraphs no chão se preenchem até o instante do impacto e têm o mesmo formato da hitbox.
- **Roteiro de cores por bioma:** uma cor dominante, uma de apoio e um acento. Varie por estado da sala: exploração, combate, sala limpa, chefe e fase 3.
- **Momentos-assinatura a projetar:** tela-título, sala que se fecha, sala limpa, revelação de raridade, intro do chefe, transições de fase, morte e vitória.

## 6. Plano de trabalho
Ao fim de cada fase: commit e evidência.

### Fase 0: auditoria e linha de base
- Faça o Step 0 (detectar o stack). Rode tudo e confirme que está verde antes de mexer:
  - `npm run typecheck`;
  - `npm test`;
  - `npm run bench`;
  - `npm run build && npm run e2e`.
- Crie uma cena de captura determinística, com seed fixa e posições de câmera fixas (por exemplo, `?debug=1&seed=…` mais um script Playwright). Ela deve gerar sempre as mesmas imagens de:
  - menu, seleção de personagem e HUD em combate;
  - cada elemento em ação, cada reação e cada inimigo;
  - as 3 fases do chefe;
  - Loom, mapa, Sanctum, vitória e derrota.
- Gere a mesma folha em escala de cinza e com simulação de daltonismo (deuteranopia, protanopia, tritanopia).
- Escreva `docs/VISUAL_AUDIT.md` com os problemas priorizados por impacto (legibilidade > coerência > beleza > detalhe), cada um com seu screenshot.

### Fase 1: bíblia de arte
- Crie `docs/ART_BIBLE.md` com:
  - tokens de paleta por bioma, com valores;
  - faixas de valor e regras de luz;
  - materiais e linguagem de formas;
  - regras e orçamentos de VFX;
  - curvas e durações de animação da UI.
- Todo código novo lê esses tokens de forma data-driven, a partir de `src/data/`. Sem números mágicos.

### Fase 2: luz, atmosfera e pós-processo
- Color grading por bioma (curvas ou LUT gerada em código) e tonemapping consistente.
- Bloom só acima do limiar (emissivo > 1) e vinheta sutil.
- Névoa de altura e partículas ambientais.
- Luz de preenchimento e contraluz que deem profundidade ao plano isométrico.
- Sombras com qualidade por preset.
- Oclusão de contato barata (vertex AO ou blob shadows) onde SSAO sair caro.
- Pós-processo reativo (aberração cromática curta em impactos grandes) só com "Reduzir flashes" desligado.

### Fase 3: materiais e shaders
- **Shader de ator:**
  - rampa de luz estilizada e rim light;
  - hit flash;
  - dissolve com borda brilhante no spawn e na morte;
  - overlays de status (congelado, queimando, envenenado…) dirigidos pelos dados de cada elemento.
- **Ambiente:**
  - variação de cor por ruído, sem texturas externas;
  - vento na folhagem e emissivos pulsando;
  - decals procedurais (rachaduras, musgo, runas).
- Pré-compile os shaders na transição de sala, para evitar engasgos.

### Fase 4: silhueta, modelos e animação
- Revise cada modelo procedural na distância real da câmera:
  - silhueta única por arquétipo;
  - formas secundárias;
  - proporções heroicas para o jogador.
- Animação procedural:
  - idle respirando;
  - inclinar-se no movimento;
  - antecipação e follow-through nos ataques;
  - squash & stretch nos impactos;
  - pose de conjuração.
- Composição de níveis:
  - kits de props por bioma, com regras de espalhamento;
  - pontos focais e caminhos legíveis;
  - bordas que enquadram a arena.

### Fase 5: VFX de magia
- **Toda magia em camadas:** conjuração → trajetória/rastro → impacto → resíduo.
  - Cada elemento tem forma própria.
  - Cada reação tem assinatura única.
  - Crítico, resistido e imune têm leituras diferentes.
- Telegraphs nunca ficam encobertos por VFX do jogador; controle isso com ordem de render e opacidade.
- Respeite os orçamentos do skill technical-artist-vfx (partículas vivas, overdraw, luzes dinâmicas), com degradação por preset.

### Fase 6: game feel visual
- Hit stop, kick de câmera e shake por trauma.
- Flash de dano e números de dano agrupados.
- Morte de inimigo marcante.
- Recompensas que escalam por raridade.
- Sala limpa como momento de alívio.
- Intro e transições do chefe cinematográficas, curtas e puláveis.

### Fase 7: UI premium
- Hierarquia tipográfica e grid de espaçamento.
- Curvas de animação consistentes e iconografia coesa.
- Estados de foco bem acabados.
- Logo, tela de carregamento e menu com cena viva bem composta.
- Valide em:
  - 1280×800, 1920×1080, 2560×1440, 3840×2160 e 21:9;
  - escala de UI de 80% a 150%;
  - textos em PT-BR, que são mais longos.

### Fase 8: desempenho e presets
- Presets Baixo, Médio, Alto e Ultra.
- Instancing para props e partículas; limite de draw calls.
- Meça com `npm run bench` e com o contador de FPS de debug.
- Registre em `docs/PERFORMANCE_REPORT.md` o que foi medido e o que depende de hardware real (GPU dedicada, integrada, Steam Deck).

### Fase 9: validação final
- Folha de antes e depois de todas as cenas de captura (deviceScaleFactor 2), também em escala de cinza e com simulação de daltonismo.
- Checagem de flashes e matriz de resoluções.
- `npm test`, `npm run bench` e `npm run build && npm run e2e` verdes.
- Nenhum asset sem licença.

## 7. Critérios de aceitação
- [ ] Em escala de cinza, jogador, telegraphs e projéteis inimigos se distinguem em todas as cenas de captura.
- [ ] Os 10 elementos são identificáveis só por forma e movimento.
- [ ] Toda combinação de magia do vertical slice é visualmente diferente das suas partes.
- [ ] Toda ação tem feedback visual: conjurar, acertar, crítico, matar, reação, bloqueio/imune, coletar, revelar raridade.
- [ ] Nenhum efeito passa de 3 flashes por segundo em área grande, e "Reduzir flashes" foi verificado.
- [ ] Contraste de texto ≥ AA, e nenhuma informação só por cor.
- [ ] Orçamento de desempenho cumprido:
  - simulação < 4 ms por tick no bench;
  - pausas de GC não aumentaram;
  - FPS em hardware real medido, ou marcado como "não medido".
- [ ] Zero assets externos sem licença registrada e zero elementos reconhecíveis de outros jogos.
- [ ] Todos os testes e o E2E passando, e nenhuma feature removida.

## 8. Forma de trabalhar
- Uma área por vez, com a menor mudança que resolve. Mostre antes e depois. Um commit por fase, com mensagem convencional.
- A cada fase, atualize:
  - `ART_BIBLE.md`;
  - `DEVELOPMENT_LOG.md`;
  - `BUG_TRACKER.md`;
  - `PERFORMANCE_REPORT.md`;
  - `ASSET_LICENSES.md`.
- Se uma melhoria visual piorar a legibilidade ou o desempenho, legibilidade e desempenho vencem. Documente a troca.
- Pare e peça aprovação só para:
  - compras e serviços pagos;
  - publicação externa;
  - ações irreversíveis;
  - compromissos legais;
  - uso de IA generativa ou de asset de terceiros.

## 9. Relatório final (em português)
1. Resumo do que mudou visualmente, com links para as folhas de antes e depois.
2. Tabela Feito / Parcial / Não iniciado por fase, com evidência.
3. Números de desempenho medidos e o que ainda falta medir.
4. Riscos, trocas feitas e próximos passos recomendados.
