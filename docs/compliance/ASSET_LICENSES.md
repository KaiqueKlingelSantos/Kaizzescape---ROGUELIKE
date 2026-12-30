# Licenças de assets — índice e lacunas

Versão 0.1 · 2026-12-24. **A fonte única é [`docs/ASSET_LICENSES.md`](../ASSET_LICENSES.md).** Este arquivo só aponta diferenças.

## Conferência contra a pasta `public/`

| Pasta | Arquivos | Registrado? |
|---|---|---|
| `models/heroes` | 6 `.glb` | Sim, um a um |
| `portraits` | 6 `.png` | Sim, um a um |
| `sigils` | 64 `.webp` | Sim |
| `gear` | 36 `.webp` | Sim (30/12/2026) |
| `relics` | 42 `.webp` | Sim |
| `keyart` | 7 `.webp` | Sim |
| `licenses` | 4 `.txt` | Sim; textos idênticos aos dos pacotes instalados |

Conferência feita antes de surgir `public/chronicles/` (ver L5). Não há áudio, vídeo, HDRI nem textura avulsa em `public/`.

## Lacunas

| # | Lacuna | Ação |
|---|---|---|
| L1 | O registro diz "Original content (owned by the project)", "no AI-generated content" e "not AI-generated", mas não conta que os **scripts foram escritos com assistente de IA**. Um leitor (loja, comprador, investidor) pode entender errado | REC-13 |
| L2 | `public/licenses/THIRD_PARTY_NOTICES.txt` diz que tudo foi gerado "by the game's own source code"; os heróis vêm de scripts do Blender. **Corrigido em 25/12/2026** | REC-13 |
| L3 | Origem dos trechos de ruído nos shaders | REC-12 |
| L4 | `dist-single/index.html` e `release/kaizzescape-v0.1.0-single.html` incluem three.js e fontes **sem os textos de licença**. **Corrigido em 25/12/2026** para arquivos novos; o de `release/` é antigo | REC-06. Não distribuir o de `release/` |
| L5 | A pasta nova `public/chronicles/` (de outro engenheiro, não commitada) ainda não tem linha no registro | Registrar antes do commit: script, data, uso de IA |
| L6 | Não havia tela de créditos ou licenças no jogo. **Feita em 25/12/2026** | REC-05 |
| L7 | Logo, cápsulas de loja, trailer e ícones de conquista não existem | Registrar quando forem criados |
