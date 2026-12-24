# Privacidade e LGPD

Versão 0.1 · 2026-12-24 · Fontes F-xx em [LEGAL_REQUIREMENTS.md](LEGAL_REQUIREMENTS.md#2-fontes-consultadas-em-2026-12-24). Política: [policies/PRIVACY_POLICY.md](policies/PRIVACY_POLICY.md).

## 1. O que o jogo faz com dados (verificado no código)

Busca em `src/` por `fetch`, XHR, WebSocket, `sendBeacon`, EventSource, cookies e IndexedDB: a única chamada do jogo carrega os modelos do próprio pacote (`src/render/heroAssetLoader.ts:33`). As outras três estão em `src/dev/`, fora do build. Não há cookies, conta, anúncio, telemetria ou serviço de terceiros. As fontes são locais.

| Dado | Onde | Sai do aparelho? | Pessoal? |
|---|---|---|---|
| Perfil: progresso, conquistas, 20 últimas partidas (sem data), preferências | `localStorage`, `kaizzescape.profile` e `.bak` | Não | Não identifica ninguém por si; o titular do jogo não tem acesso |
| Data e hora do último salvamento (`savedAt`) | Mesma chave (`src/save/save.ts:264`) | Não | Idem |
| Cópias de segurança de save novo ou danificado | `.newer`, `.damaged` | Não | Idem |

Idioma do navegador, controle conectado e preferência de movimento reduzido são lidos na hora, sem envio.

**Exclusão:** Configurações → Controles → apagar progresso (`resetProgress`, `src/app/main.ts:429`). **Falha:** as cópias `.newer` e `.damaged` permanecem (`src/save/save.ts:275`). Ver REC-03.

**Terceiros:** hospedagem web, Steam e itch.io tratam dados dos próprios usuários, como endereço IP e compra. Devem ser citados na política.

## 2. Quando a LGPD passa a importar

| Situação | Dados | Base legal **a validar por advogado** |
|---|---|---|
| Jogo offline | Nenhum recebido | Em princípio, não há tratamento pelo titular |
| Suporte por e-mail | E-mail, conteúdo da mensagem | Execução de contrato ou legítimo interesse |
| Playtest com pessoas | Seção 3 | Consentimento |
| Venda própria | Nome, CPF, pagamento, fiscal | Contrato e obrigação legal |
| Site com registros de acesso | IP, data e hora | Obrigação legal, se aplicável (Marco Civil) |

Um agente de pequeno porte pode estar dispensado de indicar encarregado, mas deve manter canal de comunicação (F-16, NV-T). Dados de menores exigem que prevaleça o seu melhor interesse (F-17, NV-T); para crianças, há regra de consentimento de um dos pais ou responsável.

## 3. Gravador de playtest (`src/playtest/`, em construção)

Lidos em 2026-12-24: `schema.ts`, `consent.ts`, `store.ts`, partes de `playtest.ts` e `exporter.ts`, e `docs/playtest/PLAYTEST_AUDIT.md`. O módulo **ainda não está ligado ao jogo**; a tela de consentimento, a especificação e o protocolo não existiam. Reavaliar quando ficar pronto.

**Pontos positivos no código:** desligado até a pessoa aceitar; recusa gravada sem identificador; versão do texto de consentimento; chaves separadas do save; limite de tamanho; sem nome, texto livre ou *user agent*; leitura do arquivo aceita só identificadores e números; nenhum envio pela rede.

**O que coleta:** identificador aleatório do participante, grupo (A, B ou C), datas e horas das sessões, resolução, tipo de aparelho, idioma, tempos de jogo e de inatividade, escolhas, danos e resultados.

**Alerta: "anônimo" pode estar errado.** O arquivo é exportado e entregue por uma pessoa conhecida. Quem recebe pode ligar o identificador a ela pelo e-mail, pela conversa ou pela lista de participantes. Enquanto essa ligação for possível com esforço razoável, o dado deve ser tratado como **pessoal** (LGPD, arts. 5º e 12, via F-06). Usar "sem nome" ou "pseudonimizado" nos textos.

**Necessidades antes do primeiro teste com pessoas:**

| # | Requisito |
|---|---|
| PT1 | Consentimento em PT-BR com: quem recebe, o que é gravado, para quê, por quanto tempo, como apagar e que é voluntário |
| PT2 | Recusar não muda o jogo; desligar deve ser tão fácil quanto ligar |
| PT3 | Mostrar o conteúdo antes de exportar; exportar só por ação da pessoa |
| PT4 | "Apagar meus dados" deve remover sessões **e** identificador. `erase()` em `playtest.ts` foi escrito para isso, e continua gravando com novo identificador se a permissão valer: explicar na tela e testar. Desligar (`turnOff`) **não** apaga: dizer isso à pessoa. Arquivos já entregues só somem se quem os recebeu apagar |
| PT5 | Guardar a lista participante ↔ identificador separada, com acesso restrito, ou não criá-la |
| PT6 | Prazo de retenção `[A DEFINIR: ex. 90 dias após o fim da rodada]` e registro do descarte |
| PT7 | **Somente maiores de 18 anos** até haver orientação jurídica sobre menores |
| PT8 | Questionário (`PROTOCOLO.md`, citado e ainda ausente): não pedir saúde, idade exata ou outro dado desnecessário |
| PT9 | Versão comercial: remover o módulo ou mantê-lo comprovadamente desligado, com teste |

## 4. Pendências

Controlador e contato `[A DEFINIR]`; validação das bases legais; política revisada; registro das operações de tratamento quando houver playtest ou suporte.
