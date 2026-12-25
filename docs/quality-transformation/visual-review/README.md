# Galeria de revisão visual

`antes/`: versão `512a797`, 25/12/2026, build de produção, desenho por software (não mede desempenho).

| Imagem | Conteúdo |
|---|---|
| 01 a 05 | Um mundo por imagem, nível Alto, semente 8919: início, três lutas, elite, evento, loja, tesouro, luta ao vivo |
| 06 | Lutas ao vivo com o HUD nos cinco mundos |
| 07 | Seis chefes principais, fases 1 a 3 |
| 08 | 15 telas em português, 1920×1080 (interface; o cenário ao fundo está em Baixo) |

Refazer: `npm run build`, depois `node e2e/quality-tour.mjs --biome <mundo> --out <pasta>` (01 a 07) e `node e2e/uimatrix.mjs --only 1920x1080-ptbr --label <nome>` (08). A vida do herói é recarregada nas capturas, por isso aparece cheia. 

`depois/`: fim da Fase 2, 25/12/2026, mesmo método.

| Imagem | Conteúdo |
|---|---|
| 01 | Lutas em grupo nas Catacumbas, Cidadela, Ruínas e Vazio (semente 8919, comparar com `antes/06`) |
| 02 | Loja que explica, mapa com sinais, câmera do chefe |
| 03 | Dicas, primeira página, Continuar jornada, falha com saída, outra janela aberta |
