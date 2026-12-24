# Decisão de tecnologia desktop

Data: 24/12/2026. Status: **Electron, aprovado pelo dono em 24/12/2026.** Marcas: **[V]** verificado aqui · **[O]** fonte oficial lida · **[B]** só resumo de busca, página não aberta · **[N]** não verificado.

## Recomendação: Electron

A regra era preferir Tauri se atendesse aos requisitos. O Tauri renderizou o jogo aqui, mas falha em dois requisitos no Windows:

1. **Depende do WebView2 do sistema.** A Microsoft diz que um pequeno número de máquinas com Windows 10 não o tem [O1]. O jogo precisa abrir sem internet, então seria preciso embutir ou instalar esse componente.
   - A versão fixa embutida soma mais de 250 MB [O1], o que anula a vantagem de tamanho.
   - No Windows 10, a versão fixa (120 ou mais nova) exige ajustar permissões de pasta com `icacls` em aplicativos não empacotados [O1]. É mais um passo de instalação em cada máquina.
2. **Steam Overlay.** Os relatos encontrados dizem que o overlay não se conecta ao WebView2, porque a imagem é desenhada em outro processo [B1]. A Microsoft confirma que há um processo de GPU separado [O2]. No Electron existe um caminho conhecido, embora frágil.

O Electron leva o próprio Chromium: a mesma versão que testarmos é a que o jogador recebe. O custo é o tamanho: 374 MB em disco, contra um executável de 20 MB no Tauri sem o WebView2.

**O que faria a decisão mudar:** se o overlay não importar para o dono e o tamanho for prioridade, o Tauri volta a ser viável, com o instalador do WebView2 incluído no pacote.

## Comparação

"Crítico" marca os critérios que eliminam uma opção.

| Critério | Electron 45 | Tauri 2 | Neutralinojs | NW.js 0.123 | Host nativo WebView2/CEF | Navegador em modo app |
|---|---|---|---|---|---|---|
| Compatibilidade com o projeto (**crítico**) | Hearth e 6 biomas abriram [V, Linux] | Menu e Hearth abriram [V, Linux/WebKitGTK]; WebView2 [N] | Usa WebView2 no Windows [O3]; não testado | Chromium próprio [O4]; não testado | Possível; não testado | Precisa de servidor local; não testado |
| Desempenho gráfico (**crítico**) | [N] em GPU real | [N] | [N] | [N] | [N] | [N] |
| RAM no menu, render por software [V] | 700 MB | 863 MB (WebKitGTK, não representa o Windows) | Não medido | Não medido | Não medido | Não medido |
| Tamanho em disco | 374 MB [V] | 20 MB + WebView2 [V]; mais de 250 MB com versão fixa [O1] | Pequeno, mesma dependência [O3] | Não medido | WebView2: pequeno; CEF: não medido | Mínimo |
| Windows 10 e 11 (**crítico**) | Windows 10 ou mais novo [O5]; motor incluído | Depende do WebView2 | Depende do WebView2 | Sim [O4] | WebView2: depende; CEF: não | Depende do navegador do jogador |
| Atualização do jogo | Pela Steam | Pela Steam; WebView2 muda sozinho [O2] | Igual ao Tauri | Pela Steam | Varia | Motor fora do nosso controle |
| Steamworks e overlay | `steamworks.js`, com função própria para o overlay [O6] | API possível em Rust; overlay com relatos de falha [B1] | Sem caminho conhecido [N] | Semelhante ao Electron [N] | WebView2: mesmo problema; CEF: trabalho próprio | Inviável na prática |
| Segurança | Sandbox, isolamento e CSP funcionaram [V] | Boa por desenho [N] | Menos recursos [N] | Node e página na mesma thread [O4]: superfície maior | Depende de nós | Fora do nosso controle |
| Manutenção | Ativa; só as 3 últimas versões têm suporte [O7] | Ativa | Equipe menor [N] | Ativa | Toda nossa | Pouca, mas sem controle |
| Complexidade | Baixa: mesma linguagem do jogo | Média: Rust | Baixa | Baixa | Alta: C++ ou C# | Baixa, resultado amador |

### Por que não as outras

- **Neutralinojs:** mesma dependência e provável mesmo problema de overlay do Tauri, com menos recursos.
- **NW.js:** alternativa mais próxima do Electron. Perde pela separação mais fraca entre página e Node. Fica como plano B.
- **Host nativo:** seria preciso construir e manter o que o Electron já entrega (janela, protocolo local, segurança, empacotamento).
- **Navegador em modo app:** saves dentro do perfil do navegador do jogador e versão do motor imprevisível.

## Protótipo

Feito fora do projeto, em `/tmp/claude-0/s/890385817779/scratchpad/desktop`. **Tudo no Linux, com render por software (SwiftShader) e máquina compartilhada. Os números de FPS, tempo e memória não representam o jogo em um PC real.** Os processos rodaram como root com `--no-sandbox`; o sandbox do sistema não foi testado.

| Verificação | Resultado |
|---|---|
| Electron 45.8.2 abre o menu por protocolo local | Passou |
| Abre sem nenhuma interface de rede externa | Passou (menu) |
| WebGL 2 e alvos float | Passou |
| Hearth e os seis biomas | Passou, 10 a 15 FPS por software |
| Memória em run (PSS), 5 dos 6 biomas | 718 a 880 MB |
| F11 e Alt+Enter, com canvas ajustado | Passou: 1280×800 ↔ 1920×1080 |
| Alt+F4 no meio da run salva em arquivo | Passou: runs 0 → 1, saída limpa |
| Reabrir carrega o save | Passou |
| "Sair" no menu | Passou |
| Pedido de rede externo bloqueado | Passou |
| Modo exigido pelo overlay (`--in-process-gpu`) | Menu renderizou; overlay em si não testado |
| Tauri 2 no Linux | Menu e Hearth renderizaram |
| Combate, controle físico, som, sessão longa | **Não testados** |

O salvamento em arquivo usou uma **cópia** do jogo com duas linhas trocadas em `main.ts` (armazenamento e "Sair").

**Pacote Windows gerado aqui, no Linux, sem Wine:**

- Pasta win-x64 completa: 374 MB; compactada em zip: 168 MB.
- `Kaizzescape.exe`: 245 MB. Recursos do jogo: 16 MB.
- Nome, versão, ícone provisório (retrato de Kaizz) e execução sem administrador (`asInvoker`) conferidos no executável.
- Cerca de 50 MB são idiomas do Chromium, que podem ser reduzidos na fase 7.
- **O `.exe` não foi executado em Windows nem em Wine.** O executável Tauri para Windows também só foi compilado.

## Riscos aceitos com o Electron

| Risco | Resposta |
|---|---|
| Overlay: `steamworks.js` liga `in-process-gpu` e `disable-direct-composition` [O6]; há relatos de janelas fantasma e falhas [B2] | Overlay desligado por padrão, liberado só após teste com App ID real |
| `steamworks.js` não publica versão desde agosto de 2024 [V, npm] | Isolar atrás de `PlatformServices`; comparar com `steamworks-ffi-node` (0.13.0, dezembro de 2026) na fase 6 |
| Exemplo do `steamworks.js` pede para desligar o isolamento da página [O6] | Não seguir: usar o módulo só no processo principal |
| Novas versões do Chromium com frequência | Versão fixada e atualização planejada a cada lançamento |

## Fontes

- **O1** Microsoft, distribuição do WebView2: https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution (lida pela cópia oficial no GitHub, `MicrosoftDocs/edge-developer`)
- **O2** Microsoft, modelo de processos e versão Evergreen: `process-model.md` e `evergreen-vs-fixed-version.md`, mesmo repositório
- **O3** Neutralinojs, `README.md` e `CMakeLists.txt` (usa `WebView2LoaderStatic.lib`): https://github.com/neutralinojs/neutralinojs
- **O4** NW.js, `README.md`: https://github.com/nwjs/nw.js
- **O5** Electron, `README.md`: https://github.com/electron/electron
- **O6** steamworks.js, `README.md` e `index.js`: https://github.com/ceifa/steamworks.js
- **O7** Electron, política de versões: https://github.com/electron/electron/blob/main/docs/tutorial/electron-timelines.md
- **B1** Overlay e WebView2: https://github.com/MicrosoftEdge/WebView2Feedback/discussions/4019 e https://www.construct.net/en/blogs/ashleys-blog-2/trying-show-steam-overlay-1861
- **B2** Overlay no Electron: https://github.com/ceifa/steamworks.js/issues (páginas não abertas)
