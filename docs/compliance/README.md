# KAIZZESCAPE — Conformidade: índice e regras

Versão 0.1 · pesquisa e auditoria em 2026-12-24 · árvore de trabalho sobre o commit `44aaee0` (com alterações não commitadas de outros engenheiros).

> **Isto não é parecer jurídico nem contábil e não declara conformidade.** É material de trabalho para o proprietário, um advogado e um contador. Nada foi registrado, enviado, comprado, assinado ou publicado.

## Situação

**NÃO PREPARADO PARA COMERCIALIZAÇÃO.** A preparação começou com estes documentos. Os bloqueios estão em [RELEASE_COMPLIANCE_CHECKLIST.md](RELEASE_COMPLIANCE_CHECKLIST.md).

## Documentos

| Documento | Para quê |
|---|---|
| [LEGAL_REQUIREMENTS.md](LEGAL_REQUIREMENTS.md) | Normas, o que pedem, se atingem este jogo. **Contém a tabela de fontes (F-xx)** usada por todos |
| [COMPLIANCE_MATRIX.md](COMPLIANCE_MATRIX.md) | Uma linha por obrigação, com evidência e status |
| [INTELLECTUAL_PROPERTY_REGISTER.md](INTELLECTUAL_PROPERTY_REGISTER.md) | Titularidade, autoria com IA, marca, semelhanças |
| [ASSET_LICENSES.md](ASSET_LICENSES.md) | Lacunas do registro oficial `docs/ASSET_LICENSES.md` |
| [LICENSES_AUDIT.md](LICENSES_AUDIT.md) · [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) · [SBOM.md](SBOM.md) · `sbom.cdx.json` | Licenças de software |
| [PRIVACY_AND_LGPD.md](PRIVACY_AND_LGPD.md) | Dados tratados pelo jogo e pelo playtest |
| [AGE_RATING_AND_CHILD_SAFETY.md](AGE_RATING_AND_CHILD_SAFETY.md) | Classificação indicativa e ECA Digital |
| [CONSUMER_RIGHTS_AND_SALES.md](CONSUMER_RIGHTS_AND_SALES.md) | Venda, reembolso, oferta |
| [BUSINESS_AND_TAX_STRUCTURE.md](BUSINESS_AND_TAX_STRUCTURE.md) | Modelo de negócio e perguntas ao contador |
| [DISTRIBUTION_AND_STORE_REQUIREMENTS.md](DISTRIBUTION_AND_STORE_REQUIREMENTS.md) | Steam, itch.io, venda própria |
| [CONTRACTS_AND_SUPPLIERS.md](CONTRACTS_AND_SUPPLIERS.md) | Contratos necessários |
| [SECURITY_AUDIT.md](SECURITY_AUDIT.md) · [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md) · [INCIDENT_RESPONSE_PLAN.md](INCIDENT_RESPONSE_PLAN.md) | Segurança |
| [ACCESSIBILITY_AUDIT.md](ACCESSIBILITY_AUDIT.md) | O que existe, o que falta, o que não foi testado |
| [RELEASE_COMPLIANCE_CHECKLIST.md](RELEASE_COMPLIANCE_CHECKLIST.md) | Portão de lançamento e recomendações técnicas (REC-xx) |
| [policies/](policies/) | Rascunhos: termos, privacidade, suporte, reembolso, atualizações, créditos |

## Nível de evidência das fontes

A rede desta sessão **não abriu nenhuma página oficial** (`www.planalto.gov.br` e `partner.steamgames.com` foram recusados; os demais sites não foram tentados por esse motivo). A pesquisa usou um buscador restrito a domínios oficiais, que devolve trechos e resumos. Por isso:

| Marca | Significado |
|---|---|
| **NV-T** | `NOT VERIFIED AT SOURCE` — a página oficial foi localizada e o buscador devolveu trecho ou resumo dela; o texto integral não foi lido |
| **NV-CG** | `NOT VERIFIED AT SOURCE` — conhecimento geral, sem trecho oficial |
| **Código** | Verificado no repositório, com arquivo e linha |

Nenhum item jurídico passa de NV-T. Antes de qualquer uso, um profissional deve ler o texto integral vigente.

## Regras

1. Dados da empresa, CNPJ, endereço e contato ficam como `[A DEFINIR: ...]` até o proprietário informar.
2. `VALIDATED` só com evidência suficiente e, em matéria jurídica ou contábil, com o nome do profissional e a data.
3. Mudou o jogo (rede, conta, compra, telemetria, chat, IA em tempo de execução)? Refazer privacidade, classificação e matriz.
4. As fontes devem ser revistas antes do lançamento: há regulamentação em movimento (INPI, ANPD, reforma tributária).
