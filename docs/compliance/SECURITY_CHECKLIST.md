# Checklist de segurança

Versão 0.1 · 2026-12-24 · Marcado = verificado nessa data.

## Contas (proprietário)
- [ ] 2FA em GitHub, npm (se houver), e-mail, loja e banco; códigos de recuperação guardados fora do computador
- [ ] E-mail do projeto separado do pessoal
- [ ] Segundo administrador ou plano de recuperação das contas
- [ ] Cópia externa do repositório e dos arquivos-fonte de arte, com restauração testada

## Repositório
- [x] Repositório privado
- [x] Busca por padrões de segredo na árvore e no histórico, sem achado
- [ ] CI com tipos, testes, build e `npm audit` (REC-15)
- [ ] Proteção do branch principal

## A cada versão
- [ ] `npm ci` limpo; `npm audit` sem item alto ou crítico
- [ ] SBOM e avisos de terceiros refeitos
- [ ] Pasta de licenças dentro do pacote final
- [ ] Modo debug indisponível ao público (REC-02)
- [ ] Gravador de playtest ausente ou desligado, com teste
- [ ] Monitorar o tráfego do jogo por 10 minutos: só os arquivos próprios (e a plataforma)
- [ ] Save da versão anterior abre na nova
- [ ] Hash e, no desktop, assinatura do executável
- [ ] Pacote testado em máquina limpa

## Versão web
- [ ] CSP e HTTPS (REC-01)

## Versão desktop
- [ ] Itens da REC-16
- [ ] Nenhuma chave da plataforma dentro do pacote ou do Git
