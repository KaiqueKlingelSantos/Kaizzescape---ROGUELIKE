# Plano de resposta a incidentes

Versão 0.1 · 2026-12-24 · Proporcional a um jogo offline. Responsável: `[A DEFINIR]`. Contato: `[A DEFINIR]`. Substituto: `[A DEFINIR]`.

## 1. Gravidade e prazo interno (metas a aprovar)

| Nível | Exemplo | Agir em |
|---|---|---|
| Crítico | Pacote adulterado, conta de publicação invadida, vazamento de dados de playtest | 4 h |
| Alto | Versão que apaga saves; vulnerabilidade explorável em componente distribuído | 24 h |
| Médio | Falha de segurança sem exploração conhecida | 7 dias |

## 2. Passos

1. **Registrar:** data, hora, quem percebeu, prova. Não apagar nada.
2. **Conter:** voltar à versão anterior na loja; trocar senhas e tokens; encerrar sessões.
3. **Avaliar:** quais versões, pessoas e dados foram atingidos.
4. **Corrigir:** teste que reproduz, correção, nova versão.
5. **Comunicar:** aviso simples aos jogadores: o que houve, o que fazer. Avisar a loja.
6. **Aprender:** causa e ação preventiva em até 7 dias.

## 3. Dados pessoais

O jogo não envia dados ao titular. Este ponto vale para playtest, suporte ou venda própria. A regra localizada prevê comunicar a ANPD e os titulares em **3 dias úteis** após saber que o incidente atingiu dados pessoais, se houver risco ou dano relevante (F-18, NV-T; [fontes](LEGAL_REQUIREMENTS.md#2-fontes-consultadas-em-2026-12-24)). Os trechos não confirmaram regra própria para pequeno porte. **Chamar o advogado no primeiro dia.**

## 4. Cenários preparados

| Cenário | Primeira ação |
|---|---|
| Atualização corrompe saves | Retirar a versão; orientar a não apagar dados: o jogo guarda `.bak` e `.damaged` |
| Conta GitHub ou da loja invadida | Recuperar pelo suporte oficial, revogar tokens, conferir commits e versões |
| Dependência comprometida | Fixar versão segura, recompilar com `npm ci`, comparar pacote |
| Arquivo de playtest enviado à pessoa errada | Pedir exclusão, registrar, avaliar item 3 |
| Notificação de direito autoral ou marca | Não responder no impulso; guardar provas; advogado |

Simular um cenário antes do lançamento: `[A DEFINIR: data]`.
