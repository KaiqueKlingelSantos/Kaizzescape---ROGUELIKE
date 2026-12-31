# KAIZZESCAPE — Notas de qualidade (0 a 10)

Data: 25/12/2026 · versão `512a797` · base: `FULL_GAME_AUDIT.md`.

**Como ler.** 5 é funcional, 7 é bom, 9 é padrão dos melhores do gênero. As notas refletem evidência, não esforço. Nenhuma área passa de 7: sem jogadores de fora e sem aparelho real, uma nota maior seria palpite. "Validação" diz o que só uma pessoa ou um aparelho pode confirmar.

| # | Área | Nota | Em uma frase | Validação |
|---|---|---|---|---|
| 1 | Combate | **6,5** | Controle e justiça muito bons; falhas no controle, na fenda e no peso dos golpes | Jogadores, controle físico |
| 2 | Direção artística | **7** | Mundos, arenas e pinturas com identidade; personagens pequenos, salas vazias no centro, projéteis chapados | Seu olho, tela real |
| 3 | Biomas | **6** | Visual próprio, mas três dividem o mesmo mapa e o mesmo evento | Jogadores |
| 4 | Personagens | **7** | Seis heróis modelados com regras próprias; Garrow e Sel simples, quase ninguém fala | Jogadores |
| 5 | Inimigos | **5** | Boas regras individuais desperdiçadas em ondas de um | Jogadores |
| 6 | Chefes | **7** | Oito lutas distintas; o corpo some atrás da barra, sem voz e sem música própria | Jogadores |
| 7 | Exploração | **4,5** | Um corredor com becos; a versão melhor está desligada | Você, na Floresta nova |
| 8 | Narrativa | **6** | Texto excelente, fora da partida; duas páginas impossíveis de abrir | Leitores |
| 9 | Progressão | **5,5** | Clara e justa, porém curta e com números pequenos | Jogadores |
| 10 | Áudio | **4** | Efeitos amplos; uma só música de 8 compassos, sem ambiente, nunca ouvida por ninguém | Ouvido humano |
| 11 | UI/UX | **6** | Navegação e aparência boas; não ensina, não continua, vende às cegas | Iniciantes |
| 12 | Performance | **5,5** | Simulação folgada; imagem nunca medida em placa real | PC e Steam Deck |
| 13 | Estabilidade | **6** | Saves e testes fortes; sem recuperação de falhas nem testes automáticos | Uso prolongado |
| 14 | Rejogabilidade | **5** | Tear profundo e seis heróis; nada a buscar depois de vencer | Jogadores |

**Média: 5,8.** Ela esconde o essencial: as partes são melhores que o conjunto.

## Depois da Fase 2 (provisório)

Só mudam as áreas em que algo foi corrigido **e** conferido no jogo. Nenhuma passa de 7: ninguém de fora jogou ainda.

| Área | Antes | Agora | Por quê |
|---|---|---|---|
| Combate | 6,5 | **7** | Fenda, controle, toque curto e mira de chão corrigidos, um teste para cada |
| Inimigos | 5 | **6,5** | Grupos de 3 a 6 nas regiões 2 a 5; elites e variedade continuam como estavam |
| Exploração | 4,5 | **5** | O mapa diz o que há nas portas; o andar continua um corredor |
| Narrativa | 6 | **6,5** | Toda página abre; uma só antes da primeira luta. Os personagens ainda não falam |
| UI/UX | 6 | **7** | Ensina, continua e explica a loja. Falta provar com iniciantes |
| Estabilidade | 6 | **7** | Falha, perda de imagem e duas janelas tratadas; falta bateria automática e uso em Windows |

**Média: 6,1** (era 5,8). As outras oito áreas não mudaram.

## Depois da auditoria geral (pedido O, 31/12/2026)

Notas e evidências em `docs/quality-audit/RELATORIO.md`. Arte 7,5 · Animações 7 · Combate 7 · Inimigos 7 · Chefes 7,5 · Biomas 7 · Exploração 6 · Interface 7 · Áudio 6 · Progressão 6 · Performance 6 · Estabilidade 7 · **Experiência geral 6,5**. O detalhe abaixo é o de 25/12.

## Detalhe por área

### 1. Combate — 6,5
- **Justificativa e evidências:** velocidade plena em 0,07 s; imunidade cobre o avanço; ataques avisados; muros protegem. Fenda prende o herói (4 de 4); magias no controle causam 0 de dano a 2 e 4 m.
- **Problemas restantes:** CMB-1 a CMB-6.
- **Para subir a 8:** CMB-1, 2 e 4 resolvidos, peso dos golpes escolhido em teste cego.
- **Testes necessários:** regra automática por correção; 5 pessoas; um controle real.

### 2. Direção artística — 7
- **Justificativa e evidências:** `visual-review/antes/01` a `08`. Materiais, luz e pontos de interesse próprios; arenas desenhadas.
- **Problemas restantes:** ART-1 a ART-5, BOS-2, UX-10.
- **Para subir a 8,5:** câmera mais próxima aprovada, centro das salas composto, projéteis refeitos, telas do Lar no nível da Costura.
- **Testes necessários:** antes e depois na mesma semente; leitura em cinza e simulação de daltonismo; orçamento de desenho.

### 3. Biomas — 6
- **Justificativa e evidências:** perigo, inimigos e arte próprios. Cidadela, Ruínas e Vazio iguais em 400 de 400 sementes; um evento para todos.
- **Problemas restantes:** EXP-2, EXP-4, ART-3, AUD-3, ENM-4.
- **Para subir a 8:** formas, três eventos, ambiente sonoro e encontros próprios em cada mundo.
- **Testes necessários:** 400 sementes por bioma; pessoas reconhecem o mundo por uma imagem em cinza e pelo som.

### 4. Personagens — 7
- **Justificativa e evidências:** seis modelos com 12 animações cada, traços que mudam a jogada, capítulo próprio.
- **Problemas restantes:** ART-4, BLD-3, NAR-2.
- **Para subir a 8,5:** Garrow e Sel refeitos, falas, força inicial próxima.
- **Testes necessários:** 10 partidas e 4 pessoas por herói.

### 5. Inimigos — 5
- **Justificativa e evidências:** 48 a 64 % das ondas com um inimigo nos biomas 2 a 5; elites só com números; 16 de 24 com um ataque.
- **Problemas restantes:** ENM-1 a ENM-4, BOS-2.
- **Para subir a 7,5:** ≥ 3 por onda, traços de elite, inimigos novos.
- **Testes necessários:** contagem em 400 andares; nova medição de dano sofrido; pessoas.

### 6. Chefes — 7
- **Justificativa e evidências:** regras únicas, 3 a 7 ataques por fase, arenas próprias. Barra cobre o corpo (imagem 07).
- **Problemas restantes:** BOS-1 a BOS-4, CMB-1.
- **Para subir a 8,5:** enquadramento, falas, tema musical, pressão crescente.
- **Testes necessários:** posição do chefe na tela medida em toda a arena; derrotas por chefe com pessoas.

### 7. Exploração — 4,5
- **Justificativa e evidências:** 0 bifurcações em 2.000 andares; mapa sem sinais; um evento.
- **Problemas restantes:** EXP-1 a EXP-6, UX-3.
- **Para subir a 7:** Floresta nova aprovada e ligada, sinais no mapa. **A 8:** o mesmo em cinco mundos.
- **Testes necessários:** geração em massa; 7 de 10 pessoas explicam a rota.

### 8. Narrativa — 6
- **Justificativa e evidências:** cerca de 7.900 palavras em inglês e 7.300 em português, originais; quase nada durante a partida.
- **Problemas restantes:** NAR-1 a NAR-3, BOS-3, UX-9.
- **Para subir a 8:** páginas corrigidas e falas que reagem ao que aconteceu.
- **Testes necessários:** prova automática de que toda página abre; leitores nos dois idiomas.

### 9. Progressão — 5,5
- **Justificativa e evidências:** 1.960 Ecos no total; robô esgota em 17 expedições.
- **Problemas restantes:** PRG-1, 3 e 4.
- **Para subir a 8:** objetivos longos e melhorias que se sentem.
- **Testes necessários:** 10 pessoas até 90 % dos desbloqueios.

### 10. Áudio — 4
- **Justificativa e evidências:** uma progressão de acordes para tudo; nenhum ambiente; 31 eventos mudos.
- **Problemas restantes:** AUD-1 a AUD-5.
- **Para subir a 7:** temas por mundo, ambiente, eventos cobertos **e** aprovação de ouvido.
- **Testes necessários:** sessão de escuta em fone, notebook e TV; medida de volume.

### 11. UI/UX — 6
- **Justificativa e evidências:** 68 telas verificadas em 4 configurações, sem corte nem sobreposição; Tear explica bem. Falta ensino, continuar e informação na loja.
- **Problemas restantes:** UX-1 a UX-10, EXP-3.
- **Para subir a 8:** UX-1 a UX-4 resolvidos e aprovados com iniciantes.
- **Testes necessários:** 5 iniciantes sem ajuda; controle; leitor de tela.

### 12. Performance — 5,5
- **Justificativa e evidências:** p99 de 0,51 ms com 60 inimigos; montagem de andar de 413 a 484 ms; nenhuma medida em placa de vídeo.
- **Problemas restantes:** PRF-1 a PRF-5.
- **Para subir a 7,5:** medidas registradas em um PC e em um Steam Deck, montagem < 120 ms.
- **Testes necessários:** só aparelho real decide.

### 13. Estabilidade — 6
- **Justificativa e evidências:** 1.421 testes de unidade e 12 de desempenho, 0 falhas; save com cópia e migrações. Falha repetida congela; duas abas apagam progresso.
- **Problemas restantes:** STB-1 a STB-5, ENG-1, UX-2.
- **Para subir a 8:** esses itens com testes, e bateria automática.
- **Testes necessários:** perda de vídeo simulada, processo encerrado, partida longa em Windows.

### 14. Rejogabilidade — 5
- **Justificativa e evidências:** montagens variadas (mediana 47, percentil 99 em 129); sem dificuldade nem semente.
- **Problemas restantes:** PRG-2, BLD-1, BLD-2, EXP-1, EXP-4.
- **Para subir a 8:** níveis de dificuldade, relíquias com comportamento, caminhos diferentes.
- **Testes necessários:** quantas partidas as pessoas jogam sem que alguém peça.
