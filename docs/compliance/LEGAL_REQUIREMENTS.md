# Requisitos legais

Versão 0.1 · 2026-12-24 · Evidência das fontes: ver [README](README.md#nível-de-evidência-das-fontes). **Nenhum texto integral foi lido; todos os itens são `NOT VERIFIED AT SOURCE`.**

## 1. Premissas (conferidas no código)

Jogo premium, um jogador, offline. Sem conta, compra interna, anúncio, chat, multijogador ou telemetria. A única chamada de rede do jogo busca os próprios arquivos (`src/render/heroAssetLoader.ts:33`). O progresso fica em `localStorage` (`src/app/main.ts:74`). Venda e canal ainda não existem. Se algo disso mudar, esta análise deixa de valer.

## 2. Fontes consultadas em 2026-12-24

| ID | Norma ou documento | URL | Evidência |
|---|---|---|---|
| F-01 | Lei 14.852/2024 (marco legal dos jogos eletrônicos) | https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2024/lei/l14852.htm | NV-T (existe) |
| F-02 | Decreto 13.138, de 14/10/2026 | https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13138.htm | NV-T (existe) |
| F-03 | Lei 15.211/2025 (ECA Digital) | https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm | NV-T (existe) |
| F-04 | Decreto 12.880, de 18/03/2026 | https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12880.htm | NV-T (existe) |
| F-05 | Portaria MJSP 1.048, de 15/10/2025 (classificação indicativa) | https://bibliotecadigital.mj.gov.br/bitstream/1/15993/2/PRT_GM_2025_1048.pdf | NV-T |
| F-06 | Lei 13.709/2018 (LGPD) | https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm | NV-T por meio de documentos da ANPD; a página da lei não apareceu na busca |
| F-07 | Lei 8.069/1990 (ECA) | https://www.planalto.gov.br/ccivil_03/leis/l8069.htm | NV-T |
| F-08 | Lei 9.610/1998 (direitos autorais) | https://www.planalto.gov.br/ccivil_03/leis/l9610.htm | NV-T |
| F-09 | Lei 9.609/1998 (programa de computador) | https://www.planalto.gov.br/ccivil_03/leis/l9609.htm | NV-T |
| F-10 | Lei 9.279/1996 (propriedade industrial) | https://www.planalto.gov.br/ccivil_03/leis/l9279.htm | NV-T |
| F-11 | Lei 8.078/1990 (CDC) | https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm | NV-T |
| F-12 | Decreto 7.962/2013 (comércio eletrônico) | https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm | NV-T |
| F-13 | Lei 12.965/2014 (Marco Civil) | https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm | NV-T |
| F-14 | Decreto 8.771/2016 | https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2016/decreto/d8771.htm | NV-T |
| F-15 | Lei 13.146/2015 (LBI) | https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm | NV-T |
| F-16 | Resolução CD/ANPD 2/2022 (pequeno porte) | https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022 | NV-T |
| F-17 | Enunciado CD/ANPD 1/2023 (dados de crianças) | https://bibliotecadigital.mj.gov.br/handle/1/10215 | NV-T |
| F-18 | Comunicação de incidente à ANPD (Resolução 15/2024) | https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis | NV-T |
| F-19 | ANPD, guia "Fornecedores de produtos ou serviços de TI" (ECA Digital) | https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-fornecedores-de-produtos-ou-servicos-de-tecnologia-da-informacao.pdf/@@display-file/file | NV-T |
| F-20 | ANPD e MJSP, perguntas e respostas do ECA Digital, 30/07/2026 | https://www.gov.br/mj/pt-br/assuntos/sua-protecao/sedigi/eca-digital/perguntas_respostas_eca_digital_30072026.pdf | NV-T |
| F-21 | INPI, registro de jogos eletrônicos | https://www.gov.br/inpi/pt-br/servicos/jogos-eletronicos | NV-T |
| F-22 | INPI, nota técnica do registro de jogos | https://www.gov.br/inpi/pt-br/servicos/jogos-eletronicos/NotatcnicaTomadaPblicadeSubsdiosJogosEletrnicos.pdf | NV-T |
| F-23 | INPI, tabela de retribuições de marcas | https://www.gov.br/inpi/pt-br/servicos/tabelas-de-retribuicao/nova-tabela-de-retribuicoes-inpi_marcas_versao-final.pdf | NV-T |
| F-24 | INPI, Manual de Marcas (buscas) | https://manualdemarcas.inpi.gov.br/projects/manual/wiki/5%C2%B716_Buscas_e_outras_refer%C3%AAncias | NV-T |
| F-25 | MJSP, jogos e aplicativos | https://www.gov.br/mj/pt-br/assuntos/seus-direitos/classificacao-1/paginas-classificacao-indicativa/jogos-e-apps | NV-T |
| F-26 | MJSP, guia prático 2025 (audiovisual) | https://www.gov.br/mj/pt-br/assuntos/seus-direitos/classificacao-1/classind-audio-visual-2025-vs-10-nova-faixa.pdf | NV-T |
| F-27 | Fazenda, CBS em 2027 | https://www.gov.br/fazenda/pt-br/assuntos/noticias/2026/dezembro/arquivo/cartilha-cbs-perguntas-e-respostas/ | NV-T |
| F-28 | MEI, ocupações permitidas | https://www.gov.br/empresas-e-negocios/pt-br/empreendedor/quero-ser-mei/quais-as-ocupacoes-que-podem-ser-mei | NV-T |
| F-29 | US Copyright Office, IA, parte 2 | https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf | NV-T |
| F-30 | Blender, licença | https://www.blender.org/about/license/ | NV-T |
| F-31 | Anthropic, termos comerciais (anúncio) | https://www.anthropic.com/news/expanded-legal-protections-api-improvements | NV-T |
| F-32 | Serviço "Obter classificação indicativa" | https://www.gov.br/pt-br/servicos/obter-classificacao-indicativa | NV-T |
| F-33 | IARC, como funciona | https://globalratings.com/how-iarc-works/ | NV-T |

Lojas: fontes próprias em [DISTRIBUTION_AND_STORE_REQUIREMENTS.md](DISTRIBUTION_AND_STORE_REQUIREMENTS.md).

## 3. Norma por norma

Em cada bloco: obrigação → parte afetada → aplica-se? → como implementar → como provar → quem valida.

### 3.1 Lei 14.852/2024 (F-01) e Decreto 13.138/2026 (F-02)

| Ponto | Conteúdo segundo os trechos | Aplicação ao jogo |
|---|---|---|
| Art. 3º | Desenvolvimento e venda livres; o Estado faz a classificação etária; sem autorização prévia; microtransações contam na classificação | Aplica-se. Classificar o jogo; não há microtransações |
| Art. 5º | Jogo é obra audiovisual interativa desenvolvida como programa de computador | Aplica-se: define o objeto |
| Art. 15 | Jogos de acesso por crianças e adolescentes seguem o seu superior interesse; medidas proporcionais e canais de escuta | Provável, pois adolescentes podem jogar. Implementar canal de suporte e avaliação documentada |
| Art. 16 | Salvaguardas em jogos com interação entre usuários | Não: não há interação |
| Art. 17 | Restringir compras feitas por crianças dentro do jogo | Não: não há compra interna |
| Decreto, cap. V | Ato do INPI definirá o registro de jogos | Ainda sem procedimento localizado: ver [IP](INTELLECTUAL_PROPERTY_REGISTER.md) |
| Decreto, cap. VI | Proteção infantojuvenil segue o Decreto 12.880; fornecedores "buscarão" desenho universal e acessibilidade | Aplica-se, ao que parece como dever de esforço. Ver [ACESSIBILIDADE](ACCESSIBILITY_AUDIT.md) |

Prova: certificado de classificação, avaliação de riscos assinada, auditoria de acessibilidade. Valida: advogado de direito digital.

### 3.2 Lei 15.211/2025 (F-03) e Decreto 12.880/2026 (F-04)

- **Vigência:** 17/03/2026 (F-03).
- **Alcance:** produtos de TI direcionados a crianças e adolescentes ou de *acesso provável* por eles. A definição do art. 2º, I, fala em produto fornecido a distância, por meio eletrônico e a pedido individual, e cita programas de computador e "jogos eletrônicos ou similares **conectados à internet** ou a outra rede" (F-03, F-19).
- **Aplica-se? QUESTÃO ABERTA.** A favor da exclusão: o jogo não se conecta. Contra: programas de computador também são citados e a venda é por download. O guia da ANPD afasta conteúdos offline, mas o exemplo do trecho é o de lojas físicas sem aplicação ou terminal conectado (F-19). Nenhuma resposta oficial localizada trata de jogo offline sem conta.
- **Caixas de recompensa (art. 20):** a definição exige pagamento. No jogo, baús e loja usam apenas ouro ganho jogando, sem dinheiro real. Em princípio não é caixa de recompensa; confirmar com advogado.
- **Aferição de idade:** a ANPD diz que nem todo jogo precisa dela (F-20).
- **Implementar de forma conservadora:** manter o jogo sem compra, anúncio, perfilamento e contato entre usuários; informar a classificação. **Provar:** seção 1 e testes. **Valida:** advogado.
- **Sanção:** os trechos do art. 35 falam em advertência, multa e teto de R$ 50 milhões por infração.

### 3.3 Lei 8.069/1990 (F-07) e Portaria MJSP 1.048/2025 (F-05)

Obrigação: não vender jogo sem classificação (art. 43, § 3º da Portaria), exibir símbolo e descritores (art. 43, § 5º) e, em distribuição só digital, autoclassificar pelo IARC ou outro meio autorizado (art. 45). **Aplica-se a todos os canais, inclusive venda própria e versão gratuita.** Detalhes: [AGE_RATING_AND_CHILD_SAFETY.md](AGE_RATING_AND_CHILD_SAFETY.md). Valida: advogado; decide: o sistema de classificação ou o MJSP.

### 3.4 Lei 13.709/2018 (F-06)

O jogo não envia dados. Aplica-se quando o titular tratar dados pessoais: playtest com pessoas, e-mails de suporte, venda própria. Detalhes: [PRIVACY_AND_LGPD.md](PRIVACY_AND_LGPD.md). Valida: advogado de proteção de dados.

### 3.5 Lei 12.965/2014 (F-13) e Decreto 8.771/2016 (F-14)

O art. 15 obriga provedor de aplicação que seja pessoa jurídica com fins econômicos a guardar registros de acesso por 6 meses. **Jogo instalado e offline: em princípio não se aplica**, porque não há aplicação acessada pela internet. **Site próprio ou versão web hospedada pelo titular: pode aplicar-se.** No itch.io ou Steam, o provedor é a loja; confirmar. Valida: advogado.

### 3.6 Lei 9.609/1998 (F-09)

| Artigo | Obrigação | Como implementar |
|---|---|---|
| 2º | Proteção de 50 anos, independente de registro | Nada a fazer; registro é opcional como prova |
| 4º | Programa feito por contratado pertence, em regra, ao contratante | Contratos escritos com colaboradores |
| 7º | Licença, documento fiscal ou embalagem deve informar o **prazo de validade técnica** da versão | Definir e escrever nos termos. **Hoje ausente** |
| 8º | Durante esse prazo, prestar **assistência técnica** aos usuários no Brasil, mesmo se o produto sair de venda | Canal de suporte. **Hoje ausente** |

Prova: termos publicados e registro de chamados. Valida: advogado.

### 3.7 Lei 9.610/1998 (F-08)

Autor é a pessoa física criadora (art. 11); cessão total e definitiva exige contrato escrito e não abrange direitos morais (art. 49). Aplica-se a arte, texto, música e personagens. A autoria com IA é questão aberta: [INTELLECTUAL_PROPERTY_REGISTER.md](INTELLECTUAL_PROPERTY_REGISTER.md). Valida: advogado de propriedade intelectual.

### 3.8 Lei 9.279/1996 (F-10)

A propriedade da marca vem do registro (art. 129), vale 10 anos renováveis (art. 133) e exige atividade lícita e efetiva do requerente (art. 128, § 1º). Sinal que imita marca registrada para produto afim não é registrável (art. 124, XIX, via F-24). Nada foi depositado. Valida: advogado ou agente da propriedade industrial.

### 3.9 Lei 8.078/1990 (F-11) e Decreto 7.962/2013 (F-12)

Aplicam-se à venda a consumidor no Brasil. Itens: informação clara em português (CDC 31), publicidade não enganosa (37), vício (18 e 26), arrependimento em 7 dias (49), cláusulas abusivas (51), identificação do fornecedor e atendimento eletrônico (Decreto 2º, 4º e 5º). Como se dividem as responsabilidades entre loja e desenvolvedor é pergunta para o advogado. Detalhes: [CONSUMER_RIGHTS_AND_SALES.md](CONSUMER_RIGHTS_AND_SALES.md).

### 3.10 Lei 13.146/2015 (F-15)

O art. 63 torna obrigatória a acessibilidade de **sites** de empresas com sede ou representação no País. Aplica-se a um site próprio. Ao jogo em si: não localizada obrigação direta nesta lei; o Decreto 13.138 remete a ela (3.1). Valida: advogado e especialista em acessibilidade.

## 4. Mercado internacional (não pesquisado a fundo)

| Tema | Situação |
|---|---|
| União Europeia: Diretiva 2019/882 (acessibilidade) | Trechos indicam que cobre comércio eletrônico e isenta microempresas prestadoras de serviços (https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX%3A32019L0882). Aplicação a jogos: não localizada |
| UE: consumidor, IVA, RGPD; Reino Unido; EUA: COPPA | NV-CG, não pesquisados. Analisar antes de vender por canal próprio no exterior |
| Alemanha e Indonésia: classificação exigida no Steam | Ver [DISTRIBUTION](DISTRIBUTION_AND_STORE_REQUIREMENTS.md) |
| Autoria com IA nos EUA | F-29; ver registro de PI |
