# Lista para publicar na Steam

Situação em 24/12/2026. Nada foi enviado, comprado ou registrado.

## Pronto

- [x] Tecnologia escolhida e aprovada pelo dono: Electron
- [x] Pacote win-x64 montado por um comando, repetível e conferido
- [x] Saves em arquivo, com gravação segura, cópias e recuperação
- [x] O jogo abre sem internet e sem Steam
- [x] Script do SteamPipe preparado a partir de modelo, sem envio

## Falta, e depende do dono

- [ ] Testar em PC com Windows 10 e 11 (`TEST_REPORT.md`)
- [ ] Definir o PC mínimo e a meta de FPS
- [ ] Conta Steamworks, contrato, dados fiscais e taxa
- [ ] App ID e Depot ID
- [ ] Conferir os nomes dos campos do SteamPipe na página oficial
- [ ] Decidir sobre assinatura digital do executável (custo anual)
- [ ] Bloqueios legais de `docs/compliance/RELEASE_COMPLIANCE_CHECKLIST.md`

## Falta, e depende do projeto

- [ ] Corrigir o que o teste no Windows mostrar
- [ ] Medir FPS e memória em placas Intel, AMD e NVIDIA
- [ ] Controle físico e Steam Deck
- [x] Aviso de fotossensibilidade e tela de créditos e licenças (25/12/2026). Falta revisão profissional do texto e o nome do autor
- [ ] Separar ajustes gráficos do progresso, antes da nuvem
- [ ] Integração Steamworks (fase 6), só com App ID real

## No dia do envio, com autorização

1. `npm run desktop:build` a partir de um commit limpo.
2. `npm run desktop:steam` com `STEAM_APP_ID` e `STEAM_DEPOT_ID`. O modelo sai com `Preview` ligado: a primeira execução só confere.
3. Enviar sem ativar em nenhuma branch.
4. Ativar em uma branch privada com senha, instalar pela Steam em um PC limpo e repetir os testes, com save de uma versão anterior.
5. A branch `default` e o lançamento são decisões separadas do dono.
