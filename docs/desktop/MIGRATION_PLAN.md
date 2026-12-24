# Plano de migração para Windows e Steam

Tecnologia: Electron (`TECHNOLOGY_DECISION.md`), aprovada pelo dono em 24/12/2026. Implementada em `desktop/`; montagem em `BUILD_GUIDE.md`, resultados em `TEST_REPORT.md`.

## Regras em todas as fases

- A versão web continua com os mesmos comandos e os testes atuais passando.
- O código desktop fica em `desktop/`, com `package.json` próprio.
- Sem mudança de balanceamento, mecânica ou visual.
- O jogo sempre abre sem internet e sem Steam.
- Resultado no Linux ou por software nunca conta como aprovação no Windows.

| Fase | Situação |
|---|---|
| 1 Diagnóstico | Feita: `ARCHITECTURE_AUDIT.md` |
| 2 Tecnologia | Feita e aprovada |
| 3 Ambiente | Feita |
| 4 Versão Windows | Implementada e testada no Linux; **falta testar em Windows** |
| 5 Saves | Implementada e testada no Linux; falta testar em Windows. Disco cheio só foi simulado como erro de gravação |
| 6 Steamworks | Bloqueada: precisa do App ID |
| 7 Otimização e testes | Bloqueada: precisa de PCs reais |
| 8 Build de produção | Implementada; falta abrir em Windows limpo |
| 9 Pacote Steam | Modelo e comando prontos; campos não conferidos na página oficial |
| 10 Validação final | Não iniciada |

## Fase 1 — Diagnóstico

- **Objetivo:** saber o que o jogo usa e o que impede o desktop.
- **Arquivos:** `docs/desktop/ARCHITECTURE_AUDIT.md`.
- **Mudanças:** só documentação.
- **Riscos:** o jogo muda enquanto a auditoria envelhece. Rever os pontos de encaixe no início da fase 4.
- **Aprovação:** dono leu e aceitou.
- **Testes:** nenhum.

## Fase 2 — Tecnologia

- **Objetivo:** escolher uma única tecnologia, com prova de renderização.
- **Arquivos:** `docs/desktop/TECHNOLOGY_DECISION.md`; protótipo fora do projeto.
- **Mudanças:** nenhuma no jogo.
- **Riscos:** decidir sem ter visto o jogo no Windows. Por isso a fase 4 começa com um teste rápido em PC real.
- **Aprovação:** dono confirma Electron.
- **Testes:** protótipo no Linux (feito).

## Fase 3 — Ambiente

- **Objetivo:** montagem repetível, com versões fixas.
- **Arquivos novos:** `desktop/package.json`, `desktop/package-lock.json`, `desktop/.gitignore`, `desktop/scripts/`.
- **Arquivos alterados:** `package.json` (comandos `desktop:*`) e `.gitignore` da raiz.
- **Mudanças:** baixar o Electron com conferência de checksum; comando separado do `npm run build`.
- **Riscos:** interferir na build web. Evitado com pasta e saída próprias.
- **Aprovação:** clone limpo monta as duas versões com os comandos documentados.
- **Testes:** `npm test`, `npm run build` e `npm run e2e` iguais a antes.

## Fase 4 — Versão Windows

- **Objetivo:** o jogo em janela própria, pronto para jogar.
- **Arquivos novos:** `desktop/src/` (processo principal, ponte e protocolo local), ícone original.
- **Arquivos alterados:** `src/app/main.ts` (botão "Sair", pausa ao perder o foco), `src/ui/menus.ts` e `src/ui/i18n.ts` (opção de tela cheia e mensagem de erro).
- **Mudanças:**
  - tela cheia com F11 e Alt+Enter, modo janela, tamanho mínimo, posição lembrada;
  - uma única instância; registro local de erros; aviso se a GPU ou a página cair;
  - isolamento, sandbox, CSP, navegação e rede bloqueadas, corretor ortográfico desligado na sessão.
- **Riscos:** drivers de GPU, escala de tela do Windows, notebooks com duas GPUs, alt-tab.
- **Aprovação:** o dono joga uma expedição completa em um PC com Windows.
- **Testes:** abrir em Windows 10 e 11; seis biomas; combate; resoluções de 1280×800 a 4K; escala 100, 150 e 200%; teclado, mouse e controle físico; som; sem internet; usuário sem privilégio de administrador.

## Fase 5 — Saves e configurações

- **Objetivo:** progresso em arquivo, seguro em quedas e atualizações.
- **Arquivos novos:** módulo de saves em `desktop/src/` e testes; adaptador `KeyValueStore` em `src/platform/`.
- **Arquivos alterados:** `src/app/main.ts` (escolha do armazenamento). `src/save/save.ts` só se as configurações da máquina forem separadas.
- **Mudanças:** ver "Desenho dos saves" abaixo.
- **Riscos:** antivírus ou nuvem travando o arquivo; disco cheio; duas máquinas com progressos diferentes.
- **Aprovação:** nenhum teste perde progresso já salvo.
- **Testes:** fechar no meio da run; encerrar o processo à força durante a gravação; arquivo cortado; disco cheio; save de versão mais nova; trocar os arquivos do jogo e manter o save.

## Fase 6 — Steamworks (opcional)

- **Objetivo:** conquistas, estatísticas, presença e nuvem, sem virar requisito para abrir.
- **Depende de:** conta Steamworks e App ID reais, fornecidos pelo dono.
- **Arquivos novos:** `desktop/src/steam/`, `docs/desktop/STEAMWORKS_PLAN.md`.
- **Arquivos alterados:** `src/platform/platform.ts` e `src/app/main.ts` (escolher a implementação real quando a Steam estiver ativa).
- **Mudanças:** mapear as 17 conquistas `ach.*`; biblioteca só no processo principal; falha na Steam volta para `NullPlatform`.
- **Riscos:** overlay instável; biblioteca sem atualização; conta de teste misturada com real.
- **Aprovação:** com a Steam fechada o jogo é idêntico; com a Steam, cada conquista aparece uma vez.
- **Testes:** Steam aberta, fechada e offline; overlay com alt-tab e tela cheia. Se o overlay falhar, fica desligado.

## Fase 7 — Otimização e testes

- **Objetivo:** desempenho e estabilidade medidos em máquinas reais.
- **Arquivos:** `docs/desktop/TEST_REPORT.md`; ajustes pequenos em `desktop/`.
- **Mudanças:** retirar idiomas do Chromium não usados; pedir a GPU de alto desempenho; tratar perda de contexto WebGL.
- **Riscos:** problema só em certas placas; otimização que altera o visual.
- **Aprovação:** metas de FPS e memória definidas pelo dono antes de medir. Sugestão: 60 FPS em 1080p no preset Médio.
- **Testes:** Intel, AMD e NVIDIA; sessão de 2 horas com memória registrada; queda do processo de GPU; Steam Deck via Proton.

## Fase 8 — Build de produção

- **Objetivo:** `dist-desktop/` com a pasta win-x64 completa.
- **Arquivos novos:** scripts de empacotamento em `desktop/scripts/`, `docs/desktop/BUILD_GUIDE.md`.
- **Mudanças:** nome, versão, ícone, `build-info.json`, avisos de licença (jogo, Electron e Chromium), proteções do Electron ativadas.
- **Riscos:** incluir arquivo de teste; versão errada; antivírus acusar o executável.
- **Aprovação:** mesma entrada gera os mesmos arquivos de jogo; nenhum modo de depuração exposto pelo shell.
- **Testes:** conferir a lista de arquivos; abrir em Windows limpo; repetir a fase 4 no pacote final.

## Fase 9 — Pacote Steam

- **Objetivo:** pasta pronta para o SteamPipe, sem envio.
- **Arquivos novos:** `desktop/steam/` com modelos e identificadores marcados como exemplo.
- **Mudanças:** separar pacote Steam de qualquer instalador; excluir `steam_appid.txt`.
- **Riscos:** conferir nomes de campos na página oficial, que não pôde ser aberta aqui.
- **Aprovação:** dono confere os campos com o painel Steamworks aberto.
- **Testes:** com autorização do dono, envio para branch privada e instalação por ela.

## Fase 10 — Validação final

- **Objetivo:** decidir se pode ser publicado.
- **Arquivos:** relatório final em `docs/desktop/`.
- **Mudanças:** só correções de bloqueios.
- **Riscos:** aprovar com item não testado.
- **Aprovação:** todos os itens passaram ou o dono aceitou por escrito cada exceção.
- **Testes:** instalação limpa em Windows 10 e 11; campanha completa; atualização entre duas versões; sem internet; conferência de `docs/compliance/RELEASE_COMPLIANCE_CHECKLIST.md`.

## Desenho dos saves

**Local:** `%APPDATA%\Kaizzescape\saves\`, por usuário do Windows e fora da pasta de instalação. Um arquivo por chave atual: `kaizzescape.profile.json`, `.bak`, `.newer`, `.damaged`.

**Versão:** continua o envelope atual, com `SAVE_VERSION`, migrações em ordem e checksum. O shell não interpreta o conteúdo.

**Fechamento:** ao fechar a janela, o shell espera o jogo concluir e salvar a partida, por até 3 segundos.

**Gravação:** arquivo temporário, descarga em disco e troca de nome. Uma queda deixa o arquivo antigo ou o novo, nunca metade. Se o Windows negar a troca, algumas tentativas e depois o aviso de falha que o jogo já tem.

**Recuperação:** principal → `.bak` → cópias de sessão → perfil novo. Save apagado de propósito não volta sozinho. Se o Windows não deixar ler o arquivo, o jogo avisa e oferece tentar de novo, em vez de começar do zero. A cópia de sessão é nova: ao abrir, guardar o save válido em `saves\backups\`, mantendo as últimas cinco.

**Sem sobrescrever por acidente:**

- uma única instância do jogo;
- save de versão mais nova é guardado à parte (já existe);
- save ilegível é guardado antes de começar um novo (já existe);
- só nomes de chave conhecidos são aceitos.

**Quedas:** o progresso salvo permanece. A run em curso se perde, como hoje. Suspender runs seria uma função nova do jogo, fora deste plano.

**Saves da versão web:** ficam no navegador do jogador e o desktop não os alcança. Como nunca houve versão desktop, não há migração a fazer. Exportar e importar pode ser proposto depois.

**Steam Cloud (só na fase 6):**

1. Sincronizar apenas `kaizzescape.profile.json`. Backups, registros e posição da janela ficam locais.
2. Antes de ligar, separar as configurações da máquina (qualidade e escala de resolução) do progresso. Sem isso, o PC e o Steam Deck trocariam ajustes gráficos.
3. Em conflito, o jogo **nunca mistura** dois progressos. Vale a versão escolhida pelo jogador na Steam, e a cópia de sessão guarda a que estava na máquina. Confirmar na documentação oficial como a Steam apresenta essa escolha.
4. A nuvem só é ligada depois de testar duas máquinas, com uma delas offline.

## Atualizações

- **Do jogo:** só pela Steam, que troca os arquivos da instalação. Sem atualizador interno e sem pedido de rede.
- **Dos saves:** ficam fora da instalação e são migrados pelo próprio jogo.
- **Volta de versão:** a versão antiga guarda o save novo à parte e começa outro. O jogador recupera o progresso ao atualizar de novo; testar esse caminho na fase 5.
- **Do Electron:** versão fixa no `package-lock.json`. Só as três últimas versões principais têm suporte, então rever a cada lançamento e ao surgir correção de segurança.

## O que preciso do dono

1. Um PC com Windows 10 ou 11 para a lista do `TEST_REPORT.md`. Sem ele, nada além da montagem pode ser aprovado.
2. PC mínimo e metas de desempenho, antes da fase 7.
3. Conta Steamworks e App ID, só na fase 6.
