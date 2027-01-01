# Narrativa: o padrão da escrita

01/01/2027. A fonte única dos fatos é a [LORE_BIBLE](../chronicles/LORE_BIBLE.md).

**O padrão:** a história acontece enquanto se joga. O livro é para quem quer mais, nunca uma parada obrigatória.

| Onde | O que existe | Regra |
|---|---|---|
| Abertura | Um filme curto no primeiro início | Dá para pular; volta pelo menu |
| Livro das Crônicas | Seis mundos e seis heróis | Toda página pode ser aberta (`e2e/chronicles.mjs`) |
| Lutas | Falas dos chefes, que lembram encontros e derrotas | Nada para o jogo; até 90 letras (`tests/voices.test.ts`) |
| Lar | Garrow e Sel reagem à última jornada | A mesma situação dá a mesma fala |
| Mundo | Vestígios nas salas | Curtos, e ficam guardados no livro |

**Regras de texto:** fatos novos só na bíblia; nenhuma fraqueza ou golpe que a luta não tenha; pronomes já decididos; um glossário para os dois idiomas ([GLOSSARIO](../quality-audit/GLOSSARIO.md), `tests/wording.test.ts`).

## O que falta
- **Você revisar** as falas de chefes, de Garrow e Sel e os vestígios.
- Leitores nativos nos dois idiomas.
- Voz gravada depende de elenco e dinheiro. Não está prevista.
