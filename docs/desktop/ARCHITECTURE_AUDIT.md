# Auditoria de arquitetura para a versão desktop

Data: 24/12/2026. Projeto na versão 0.1.0, com trabalho em andamento não commitado (números de linha podem mudar). Nenhum arquivo do jogo foi alterado.

**Como ler as marcas:** **[V]** verificado aqui (código lido ou programa executado) · **[O]** fonte oficial lida · **[B]** só um resumo de busca, página não aberta · **[N]** não verificado.

## Resumo

- O jogo já está quase pronto para uma janela própria: caminhos relativos, sem servidor, sem serviço externo, tudo local. [V]
- Um protótipo descartável abriu a build real em uma janela Electron no Linux, sem rede, e entrou no Hearth e nos seis biomas. [V]
- Só o salvamento e o botão "Sair" pedem mudança no código do jogo, e os dois já têm o ponto de encaixe pronto. [V]
- **Recomendação: Electron.** Motivos em `TECHNOLOGY_DECISION.md`; etapas em `MIGRATION_PLAN.md`.
- Nada foi executado no Windows nem em GPU real. [N]

## 1. Arquitetura atual

| Item | Estado | Evidência |
|---|---|---|
| Linguagem | TypeScript 7 estrito, HTML e CSS; Python/Blender só para produzir arte | `package.json`, `tsconfig.json`, `art/blender` [V] |
| Render | three.js 0.187, WebGL 2, bloom e passe final próprio | `src/render/renderer.ts:69` [V] |
| Interface | DOM sobre o canvas, sem framework | `src/ui/dom.ts` [V] |
| Simulação | Passo fixo de 60 Hz, separada do render e do DOM | `docs/TECHNICAL_ARCHITECTURE.md` §2–3 [V] |
| Áudio | Web Audio, tudo sintetizado, sem arquivos de som | `src/audio/audio.ts:71` [V] |
| Entrada | Teclado, mouse e Gamepad API, com remapeamento | `src/input/input.ts:219` [V] |
| Ponto de entrada | `index.html` → `src/app/main.ts` (`boot()`) | [V] |
| Plataforma | Interface `PlatformServices`; hoje só `NullPlatform`, sem rede | `src/platform/platform.ts` [V] |

**Produção hoje:** `npm run build` gera `dist/`, arquivos estáticos para qualquer servidor. `npm run build:single` gera um único HTML. [V]

## 2. Dependências

- **Críticas no jogo:** `three`, `@fontsource/cinzel`, `@fontsource/inter` e `@fontsource/eb-garamond` (esta em adição). `npm audit --omit=dev`: 0 vulnerabilidades. [V]
- **Só de desenvolvimento:** Vite 8, Vitest 5, TypeScript 7 e tipos. O Playwright é usado pelos scripts e2e e não está no `package.json`. [V]
- Nenhuma dependência nativa. [V]

## 3. Build e recursos

| Item | Como funciona | Serve no desktop? |
|---|---|---|
| Base do Vite | `base: './'`, caminhos relativos (`vite.config.ts`) | Sim, sem mudança [V] |
| Modelos `.glb` (6 heróis) | `fetch` com `BASE_URL` (`src/render/heroAssetLoader.ts:33`) | Sim, por protocolo próprio [V] |
| Textura dentro do `.glb` | `GLTFLoader` usa URL `blob:` | Sim; a política de segurança (CSP) precisa permitir `blob:` [V] |
| Retratos, key art, relíquias, sigilos | URLs relativas (`src/ui/art.ts:7-9`, `src/ui/hud.ts:389`) | Sim [V] |
| Fontes | Copiadas para `assets/` pelo Vite, com caminho relativo | Sim [V] |
| Script embutido no `index.html` | Um script curto do texto de carregamento | Sim; a CSP libera só o hash dele [V] |

Build completa: 17 MB, feita em cerca de 3 s aqui. [V]

Abrir `index.html` por `file://` não é o caminho proposto: scripts de módulo e `fetch` têm restrições nessa origem. O protótipo usou o protocolo próprio `kaizz://`. [V]

## 4. Salvamento

- `SaveStore` grava um envelope com versão, data, checksum e dados (`SAVE_VERSION = 5`, `src/save/save.ts:14`). [V]
- Chaves: `kaizzescape.profile`, `.bak`, `.newer` e `.damaged` (`save.ts:15-20`). [V]
- Já existem migrações v1 a v5, backup antes de cada gravação, proteção contra save de versão mais nova e cópia de save danificado. [V]
- O armazenamento é trocável: interface `KeyValueStore`, hoje ligada ao `localStorage` por `LocalStore` (`src/app/main.ts:74-98`). [V]
- Fechar a página no meio de uma run encerra a run, paga e salva, no evento `pagehide` (`main.ts:203`). [V]
- **Limite atual:** não há suspensão de run. Em uma queda, a run em curso se perde; o perfil já salvo permanece. [V]
- As configurações (qualidade gráfica, teclas) ficam dentro do perfil. Com nuvem, iriam de uma máquina para outra. [V]
- O módulo de playtest usa chaves próprias no `localStorage` (`src/playtest/browser.ts`). [V]

## 5. APIs do navegador

| API | Uso | Resultado |
|---|---|---|
| WebGL 2 com alvos half-float | Render e bloom | Funcionou no Electron e no Tauri/WebKitGTK, Linux [V] |
| `localStorage` | Saves | Funciona, mas grava em banco interno do navegador: ruim para Steam Cloud. Trocar por arquivo |
| `pagehide` | Salvar ao sair | Funcionou ao fechar a janela no meio da run [V, Electron/Linux] |
| `visibilitychange` | Pausar (`main.ts:199`) | Só dispara quando a página fica oculta. Perder o foco sem ocultar não pausa: melhoria proposta |
| Web Audio | Exige gesto do usuário | O shell pode liberar o início. Som não foi ouvido aqui [N] |
| Gamepad API | Controles | Não testada com controle físico no desktop [N] |
| `matchMedia`, `navigator.language` | Movimento reduzido, idioma | Padrão [V] |
| Tela cheia, pointer lock | O jogo não usa | O shell fornece F11 e Alt+Enter [V, Linux] |

## 6. Serviços externos e caminhos absolutos

- Nenhuma chamada de rede no código do jogo. As URLs `http` encontradas são só identificadores de SVG. [V]
- Caminhos absolutos (`/models/...`) existem apenas em `src/dev`, que não vai para a build. [V]
- **Achado no protótipo:** o próprio Electron tentou baixar um dicionário ortográfico (`redirector.gvt1.com`) ao iniciar, mesmo com a opção da janela desligada. Desligar o corretor na sessão eliminou o pedido; conferido no registro de rede. [V]

## 7. Incompatibilidades

Nenhuma impede a migração. Pontos a tratar:

| Ponto | Gravidade | Tratamento |
|---|---|---|
| Saves em banco interno do navegador | Alta | Arquivos JSON na pasta do usuário |
| "Sair" oculto (`quit = null`, `main.ts:94`; o menu já o prevê em `src/ui/menus.ts:40`) | Média | Ligar ao shell |
| Sem tratamento próprio para perda de contexto WebGL | Média | Testar queda da GPU na fase 7. O three.js trata parte disso [N] |
| Mensagem de erro fala em "navegador" (`src/ui/i18n.ts:12`) | Baixa | Texto próprio para desktop |
| Versão repetida (`main.ts:55` e `package.json`) | Baixa | Uma única fonte |
| Notebook com duas GPUs pode usar a integrada | Média | Pedir a GPU de alto desempenho e testar em máquina real [N] |

## 8. Riscos da migração

1. **Steam Overlay** é instável em jogos feitos com tecnologia web (ver decisão). Deve ser opcional.
2. **Sem Windows aqui:** a primeira execução real depende do dono ou de uma máquina de testes.
3. **Desempenho em GPU real e no Steam Deck** ainda não medido, nem na versão web.
4. **Executável sem assinatura digital** pode gerar aviso do Windows fora da Steam. [N]
5. **Manutenção:** o Electron exige atualização periódica.

## 9. Opções e recomendação

Avaliadas: Tauri 2, Electron, Neutralinojs, NW.js, host nativo WebView2/CEF e navegador instalado em modo aplicativo. **Recomendação final: Electron**, reaproveitando o jogo sem reescrita e mantendo a build web independente.
