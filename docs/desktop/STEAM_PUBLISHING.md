# Publicação na Steam: como funciona

Data: 24/12/2026. **Nada foi enviado, comprado ou registrado.** Este projeto não tem App ID nem conta Steamworks.

**Limite importante:** `partner.steamgames.com` está bloqueado nesta rede. Nenhuma página oficial da Valve foi aberta.

- **[B]** trecho de página oficial visto em resultado de busca.
- **[T]** só fonte de terceiros.
- **[N]** não confirmado; conferir na página indicada antes de usar.

## Os quatro estados de uma build

| Estado | Onde está | Quem vê | O que falta para avançar |
|---|---|---|---|
| **Local** | `dist-desktop/` no nosso computador | Só nós | Testes da fase 8 |
| **De teste** | A mesma pasta em um PC Windows limpo, ou uma branch privada da Steam | Equipe e convidados | App ID, para usar a Steam |
| **Enviada** | Servidores da Steam, com um número de build | Quem tem acesso no Steamworks | Colocar em uma branch |
| **Publicada** | Branch `default` de um jogo já lançado | Todos os donos do jogo | Revisão da Valve e decisão do dono |

**Enviar não é publicar.** O lançamento é uma ação separada, feita no painel pelo dono.

## Conceitos

- **App ID:** identificador do jogo, criado no Steamworks. Nunca inventar um.
- **Depot:** conjunto de arquivos. Uma build pode ter um ou mais depots. [B1] Proposta: um depot para Windows 64 bits.
- **Build:** resultado do envio, feito por linha de comando com o Steamworks SDK. [B1]
- **Branch:** aponta para uma build. No início existe só a `default`. [B2]
- **Branch privada:** a documentação recomenda uma branch de testes com senha. A senha deve ser definida **antes** de ativar a build nela. [B2]
- **Branch `default` de jogo lançado:** ativar uma build pede uma autorização extra. [B2]

## Fluxo proposto

1. Gerar e testar a pasta win-x64 (fases 8 e 10 do `MIGRATION_PLAN.md`).
2. No Steamworks, criar o depot e definir o executável de inicialização. Publicar essas configurações.
3. Enviar com o SteamCMD (`+run_app_build` [T]), **sem ativar em nenhuma branch**.
4. No painel, ativar a build em uma branch privada.
5. Instalar pela Steam em um PC limpo e testar, inclusive a atualização com save existente.
6. Somente com a aprovação do dono, ativar na `default`.

**Cuidado com `setlive`:** esse campo do script ativa a build em uma branch logo após o envio. [T] Nos nossos modelos ele ficará vazio. Existe também um modo `Preview`, que só gera registros sem enviar. [T]

## Arquivos do SteamPipe

São dois scripts VDF: um do app, que lista os depots, e um de cada depot, que aponta os arquivos. [T] Os nomes exatos dos campos **não foram confirmados na fonte**. O modelo está em `desktop/steam/`, sai com `Preview` ligado e `SetLive` vazio, e precisa ser conferido com a página `sdk/uploading` aberta.

Devem ir para o depot: a pasta win-x64 inteira, com licenças e `build-info.json`.

Não devem ir: instalador, `steam_appid.txt`, saves, registros, código-fonte, símbolos ou senhas.

## Opções de inicialização

| Item | Proposta | Situação |
|---|---|---|
| Executável | `Kaizzescape.exe`, na raiz da instalação | Pasta com esse nome gerada no protótipo |
| Argumentos | Nenhum | Decisão nossa |
| Sistema | Windows, 64 bits | Configurar no Steamworks [N] |
| Administrador | Não exigir | Conferido no manifesto do protótipo |
| Linux e Steam Deck | Começar com a versão Windows via Proton | Não testado |

Mudar as opções de inicialização exige publicar a configuração; ativar uma build não exige. Se o executável mudar de nome, a ordem das duas ações importa. [B3]

## O que depende do Steamworks

| Item | Quem faz | Fonte a conferir |
|---|---|---|
| Conta, contrato, dados fiscais e taxa por jogo | Dono | `gettingstarted/appfee` [N] |
| Página da loja, imagens, preço, classificação | Dono aprova | `store/releasing` |
| Depot, branch privada, executável | Dono, ou equipe com acesso | `store/application/depots` [N] |
| Conquistas e estatísticas | Fase 6 | `features/achievements` [N] |
| Steam Cloud: pasta, padrão de arquivos, limite | Fase 6 | `features/cloud` |
| Overlay | Fase 6, teste com App ID real | `features/overlay` |
| Compatibilidade com Steam Deck | Após testes reais | `steamhardware/compat` [N] |

**Steam Cloud:** os arquivos do Auto-Cloud são enviados depois que o jogo fecha. [B4] Raiz provável no Windows: `WinAppDataRoaming`, com a subpasta `Kaizzescape/saves`. [T] A estratégia de conflito está no `MIGRATION_PLAN.md`.

**Overlay:** a documentação cita suporte a DirectX 7 a 12, OpenGL, Metal e Vulkan, e pede iniciar a API da Steam antes do dispositivo gráfico. [B5] O funcionamento com Electron não foi testado.

## Revisão e prazos

- A página da loja é enviada para revisão **antes** da build. [B6]
- A revisão da página costuma levar de 3 a 5 dias úteis; a Valve pede envio pelo menos 7 dias úteis antes. [B6]
- A página "Em breve" precisa ficar pública por pelo menos duas semanas antes do lançamento. [B6]
- Com a página no ar e a 14 dias ou menos da data, só a Valve pode mudar a data. [B6]
- A build enviada para revisão deve estar perto da versão final. [B6]

Conferir tudo na página atual antes de marcar qualquer data. Taxa e regras comerciais estão em `docs/compliance/DISTRIBUTION_AND_STORE_REQUIREMENTS.md`.

## Segurança

- Usar uma conta de build separada, com permissão mínima. [N]
- Nunca guardar senha, token ou sessão do SteamCMD no repositório.
- Envio, ativação em branch e lançamento só com autorização explícita do dono.

## Fontes oficiais a abrir

Prefixo `https://partner.steamgames.com/doc/`:

- **B1** `store/application/builds` e `sdk/uploading`
- **B2** `store/application/builds` e `sdk/updating`
- **B3** `sdk/updating/rename_exe`
- **B4** `features/cloud`
- **B5** `features/overlay`
- **B6** `store/review_process`, `store/releasing` e https://partner.steamgames.com/steamdirect
- **T** Guias de terceiros: Codemagic (https://docs.codemagic.io/yaml-publishing/steam/), Unreal (https://docs.unrealengine.com/udk/Three/Steam.html) e Ren'Py (https://lemmasoft.renai.us/forums/viewtopic.php?p=556178)
