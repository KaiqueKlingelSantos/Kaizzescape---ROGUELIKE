# Matriz de conformidade

Versão 0.1 · 2026-12-24 · Fontes F-xx: [LEGAL_REQUIREMENTS](LEGAL_REQUIREMENTS.md#2-fontes-consultadas-em-2026-12-24); S-xx: [DISTRIBUTION](DISTRIBUTION_AND_STORE_REQUIREMENTS.md#1-fontes).

Status possíveis: NOT ANALYZED · NOT APPLICABLE — JUSTIFIED · NOT IMPLEMENTED · IN PROGRESS · IMPLEMENTED — NOT VALIDATED · VALIDATED · BLOCKED. **Todas as fontes legais são NV-T ou NV-CG, por isso nenhuma linha jurídica está VALIDATED.** Prop. = proprietário; Eng. = engenharia.

| ID | Fonte | Artigo | Obrigação | Aplica-se? | Evidência | Implementação | Resp. | Status | Pendência | Validação |
|---|---|---|---|---|---|---|---|---|---|---|
| C-01 | F-05 | 43 § 3º, 45 | Classificar antes de vender | Sim, todos os canais | Nenhuma | Questionário da loja ou pedido ao MJSP | Prop. | NOT IMPLEMENTED | Conta e respostas | Advogado |
| C-02 | F-05 | 43 § 5º | Exibir símbolo e descritores | Sim | Nenhuma | Loja, site, trailer | Prop. | BLOCKED | Depende de C-01 | Advogado |
| C-03 | F-03 | 1º, 2º | Regras do ECA Digital | Questão aberta: jogo offline | Sem rede: [PRIVACY §1](PRIVACY_AND_LGPD.md) | Manter salvaguardas | Prop. | IN PROGRESS | Parecer sobre alcance | Advogado |
| C-04 | F-03 | 20 | Sem caixa de recompensa | Vedação, se a lei alcançar | Nenhum código de pagamento em `src/`; baús usam ouro do jogo | Não vender itens aleatórios | Eng. | IMPLEMENTED — NOT VALIDATED | Confirmar leitura | Advogado |
| C-05 | F-01 | 15 | Superior interesse; canal de escuta | Provável | Nenhuma | Avaliação escrita e suporte | Prop. | NOT IMPLEMENTED | Contato | Advogado |
| C-06 | F-01 | 16 | Salvaguardas de interação | Não | Sem chat, rede ou conteúdo de usuário | — | Eng. | NOT APPLICABLE — JUSTIFIED | Rever se houver online | Advogado |
| C-07 | F-01 | 17 | Compras por crianças | Não | Sem compra interna | — | Eng. | NOT APPLICABLE — JUSTIFIED | Rever se houver DLC no jogo | Advogado |
| C-08 | F-02 | Cap. VI | Buscar desenho universal e acessibilidade | Sim (esforço) | [ACCESSIBILITY §1](ACCESSIBILITY_AUDIT.md) | REC-07 a REC-10 | Eng. | IN PROGRESS | Testes com pessoas | Advogado e especialista |
| C-09 | F-15 | 63 | Site acessível | Só com site próprio | Não há site | WCAG no site | Prop. | NOT APPLICABLE — JUSTIFIED | Rever ao criar site | Advogado |
| C-10 | F-06 | — | Tratamento de dados no jogo | Em princípio, nenhum dado recebido | [PRIVACY §1](PRIVACY_AND_LGPD.md) | Sem coleta | Eng. | IMPLEMENTED — NOT VALIDATED | Rever no desktop | Advogado |
| C-11 | F-06 | 5º, 7º, 12 | Playtest com base legal e transparência | Sim, com pessoas | `src/playtest/` incompleto | PT1–PT9 | Eng. e Prop. | IN PROGRESS | Texto, retenção, teste | Advogado |
| C-12 | F-17 | Enunciado 1 | Dados de menores: melhor interesse | Só se houver menores no teste | Nenhuma | Só maiores de 18 | Prop. | NOT IMPLEMENTED | Regra no termo | Advogado |
| C-13 | F-06 | — | Política de privacidade | Sim | Rascunho em `policies/` | Publicar após revisão | Prop. | IN PROGRESS | Controlador e contato | Advogado |
| C-14 | F-16 | 11 (conferir número) | Encarregado ou canal | Quando tratar dados | Nenhuma | Canal | Prop. | NOT IMPLEMENTED | Enquadramento | Advogado |
| C-15 | F-18 | 6º, 9º | Comunicar incidente em 3 dias úteis | Quando tratar dados | [Plano](INCIDENT_RESPONSE_PLAN.md) | Plano | Prop. | IN PROGRESS | Nomes e simulação | Advogado |
| C-16 | F-13 | 15 | Guardar registros por 6 meses | Não no jogo offline; talvez em site próprio | Sem servidor | — | Prop. | NOT APPLICABLE — JUSTIFIED | Rever com site ou web própria | Advogado |
| C-17 | F-14 | 13 | Padrões de segurança para registros e dados | Mesma condição de C-16 | Sem servidor | — | Prop. | NOT APPLICABLE — JUSTIFIED | Idem | Advogado |
| C-18 | F-11 | 31, 37 | Oferta clara e verdadeira | Sim, na venda | Sem página | Revisar textos | Prop. | NOT IMPLEMENTED | Página | Advogado |
| C-19 | F-11 | 18, 26 | Corrigir defeitos | Sim, na venda | Bug tracker | Suporte | Prop. | NOT IMPLEMENTED | Canal e prazos | Advogado |
| C-20 | F-11 | 49 | Arrependimento | Sim na venda própria; loja a confirmar | Rascunho | Política | Prop. | IN PROGRESS | Leitura para digital | Advogado |
| C-21 | F-12 | 2º, 4º, 5º | Identificação, resumo, atendimento | Sim, sobretudo na venda própria | Nenhuma | Evitar venda própria no início | Prop. | NOT IMPLEMENTED | Dados do fornecedor | Advogado |
| C-22 | F-09 | 7º | Informar validade técnica | Sim, na venda | Nenhuma | Termos | Prop. | NOT IMPLEMENTED | Definir prazo | Advogado |
| C-23 | F-09 | 8º | Assistência durante a validade | Sim, na venda | Nenhuma | Suporte | Prop. | NOT IMPLEMENTED | Canal | Advogado |
| C-24 | F-08, F-09 | 11; 4º | Titularidade documentada | Sim | Git com autor e coautoria de IA | Diário de direção; contratos | Prop. | IN PROGRESS | Efeito do uso de IA | Advogado de PI |
| C-25 | F-08 | 49 | Cessão escrita de terceiros | Se houver colaboradores | Autor único no Git | Contratos | Prop. | NOT IMPLEMENTED | Confirmar que não há terceiros | Advogado de PI |
| C-26 | F-10, F-24 | 124, 128, 129 | Não violar marca; registrar | Sim | Busca simples, inconclusiva | Busca profissional | Prop. | BLOCKED | Acesso às bases e autorização | Agente ou advogado |
| C-27 | F-21 | Lei 9.279, 2º, VI | Registro de jogo no INPI | Facultativo; procedimento não localizado | Página do INPI | Acompanhar | Prop. | BLOCKED | Regulamento | Advogado de PI |
| C-28 | MIT, OFL | — | Levar avisos de licença | Sim | `dist/licenses/` conferido; tela de créditos e arquivo único com os textos (25/12/2026) | Manter pasta e `tests/notices.test.ts` | Eng. | IN PROGRESS | Revisão jurídica | Advogado |
| C-29 | F-30 | GPL | Scripts do Blender | Só se distribuídos | Repositório privado; scripts fora do build | Não publicar | Prop. | IMPLEMENTED — NOT VALIDATED | Parecer se publicar | Advogado de PI |
| C-30 | S-05, S-12 | — | Declarar IA e conteúdo no Steam | Sim | Rascunho em DISTRIBUTION §2 | Questionário | Prop. | NOT IMPLEMENTED | Conta | Proprietário |
| C-31 | S-08 | — | Requisitos do Steam Deck | Para o selo | Piso de texto de 9 px testado em código | Teste em aparelho | Eng. | IN PROGRESS | Hardware | Teste físico |
| C-32 | F-28 | — | Formalizar atividade | A definir | Nenhuma | Contador | Prop. | NOT ANALYZED | Perguntas enviadas | Contador |
| C-33 | F-27 | — | Tributos e notas, inclusive CBS em 2027 | Sim, ao vender | Nenhuma | Contador | Prop. | NOT ANALYZED | Idem | Contador |
| C-34 | — | — | Leis de outros países | Se vender fora | Nenhuma | Por mercado | Prop. | NOT ANALYZED | Pesquisa | Advogado |
| C-35 | — | — | Dependências sem falha conhecida | Sim | `npm audit`: 0, 2026-12-24 | CI (REC-15) | Eng. | VALIDATED | Repetir a cada versão | Não jurídica |
| C-36 | — | — | Sem segredo no repositório | Sim | Busca na árvore e no histórico | CI | Eng. | IMPLEMENTED — NOT VALIDATED | Ferramenta dedicada | Eng. |
