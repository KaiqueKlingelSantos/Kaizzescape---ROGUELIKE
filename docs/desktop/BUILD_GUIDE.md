# Como montar a versão Windows

Funciona no Windows, no Linux e no macOS. Só esta primeira parte precisa de internet; o jogo pronto não precisa.

## Preparar (uma vez)

Node.js 22 ou mais novo e Git. Depois, na pasta do projeto:

```bash
npm ci
```

```bash
npm run desktop:install
```

O segundo comando instala as ferramentas da versão desktop em `desktop/node_modules`. A versão web não depende delas.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run desktop:dev` | Abre o jogo na janela desktop, direto do código |
| `npm run desktop:build` | Monta `dist-desktop/win-x64/` e confere o resultado |
| `npm run desktop:build -- --platform linux` | Monta a versão Linux, usada nos testes automáticos |
| `npm run desktop:verify` | Confere de novo um pacote já montado |
| `npm run desktop:steam` | Prepara o script do SteamPipe. **Não envia nada.** Exige App ID e Depot ID reais |
| `npm run e2e:desktop` | Testa a janela, os saves e o pacote em Linux |

A versão web continua com `npm run dev` e `npm run build`, e sai em `dist/`. Para publicar na web, use `npm run build:public` (`dist-public/`), que sai sem as ferramentas de teste. As duas nunca escrevem na mesma pasta.

## O que sai

```text
dist-desktop/
  win-x64/                 a pasta para testar ou enviar, inteira
    Kaizzescape.exe        o jogo
    resources/app.asar     arquivos do jogo e do shell
    *.dll, *.pak, *.bin    motor (Electron e Chromium)
    licenses/, LICENSE, LICENSES.chromium.html
    build-info.json        versão, commit, data do commit, versão do Electron
  win-x64.files.json       lista de arquivos com tamanho e SHA-256
```

São 25 arquivos e 360 MB (o motor ocupa quase tudo). Para testar em outro PC, compactar a pasta `win-x64` inteira em um `.zip`. Não há instalador: a Steam instala a pasta, e o teste local também não precisa.

`build-info.json` com `"uncommittedChanges": true` indica código fora do Git. Serve para teste interno; `desktop:steam` recusa esse pacote.

## O que a conferência garante

`desktop:build` termina com ela, e falha se algo não passar:

- todos os arquivos iguais aos da montagem, e nenhum faltando;
- modelos, imagens e licenças do jogo presentes;
- nenhum `steam_appid.txt`, `.env`, chave, mapa de código, save, registro ou gravador de playtest;
- mesma versão no menu, no executável e no `build-info.json`;
- nome, ícone e versão visíveis no Windows; sem pedido de administrador;
- executável que só roda este jogo, sem modos de depuração, com o arquivo do jogo selado.

Ela não prova que o jogo abre no Windows. Para isso, ver `TEST_REPORT.md`.

## Nova versão do jogo

1. Mudar `version` no `package.json` da raiz. É o único lugar: menu, executável e pacote leem dali.
2. Rodar os testes (`docs/BUILD_INSTRUCTIONS.md`) e fazer o commit.
3. `npm run desktop:build`.
4. Abrir a pasta em um PC com Windows e seguir a lista do `TEST_REPORT.md`.

O save fica fora da pasta do jogo. Trocar a pasta por uma versão nova mantém o progresso.

## Nova versão do Electron

Só as três últimas versões principais recebem correções de segurança. Ao trocar: mudar `electron` em `desktop/package.json`, rodar `npm install` dentro de `desktop/`, montar, e repetir os testes no Windows. As somas de conferência vêm do próprio pacote do Electron.

Sem acesso ao GitHub, baixar os `.zip` do Electron por outro meio e indicar a pasta em `ELECTRON_ZIP_DIR`. As somas são conferidas do mesmo jeito.

## Ícone

`desktop/icon/icon.svg` é o desenho original. Depois de mudar, `node desktop/icon/make-icon.mjs` gera `icon.ico` (nove tamanhos) e `icon.png`.

## Onde o jogo guarda os arquivos do jogador

No Windows, `%APPDATA%\Kaizzescape\`:

| Caminho | Conteúdo |
|---|---|
| `saves\kaizzescape.profile.json` | Progresso |
| `saves\kaizzescape.profile.bak.json` | Gravação anterior |
| `saves\backups\` | Como o save estava no início das últimas cinco sessões em que mudou |
| `window.json` | Tamanho e posição da janela |
| `logs\game.log` | Erros, só neste computador |
| `engine\` | Arquivos internos do motor; podem ser apagados |

## Problemas comuns

| Sintoma | Causa e solução |
|---|---|
| "Windows protegeu o computador" ao abrir | O executável não tem assinatura digital. Em teste, "Mais informações" e "Executar assim mesmo". Assinar exige certificado pago, decisão do dono |
| "is not the published file" | O `.zip` do Electron veio incompleto ou trocado. Baixar de novo |
| O jogo não abre | Ver `%APPDATA%\Kaizzescape\logs\game.log` |
