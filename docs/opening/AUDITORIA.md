# Abertura: auditoria inicial (fase zero)

Feita em 31/12/2026, lendo o código e abrindo o jogo antes de mudar qualquer coisa.

## O que o jogo tem ao ligar

| Área | Situação antes deste pedido | Consequência |
|---|---|---|
| Inicialização | Página com a marca e uma linha correndo; o jogo monta o Lar e abre o menu | Não há apresentação. O primeiro contato é uma lista de botões |
| Aviso de fotossensibilidade | Aparece uma vez por perfil, antes de tudo | A abertura vem depois dele e respeita "Reduzir clarões" |
| Som | O navegador só libera som depois de um toque. A versão Windows libera sempre | Num perfil novo, a resposta ao aviso é esse toque: a abertura já começa com som |
| Logotipo | O nome em Cinzel (fonte livre OFL), com um fio e uma agulha passando entre as letras | A ideia é boa e própria do universo. As letras são de uma fonte que qualquer um pode usar |
| Estúdio | **Nenhum nome ou marca de empresa no projeto** (GDD, créditos, documentos de conformidade) | O ato I não pode ser inventado. Fica preparado e vazio, à espera do proprietário |
| Menu | Pano rasgado à esquerda, Lar vivo à direita, cordão que se puxa até o item, agulha, som de foco e de confirmação | Aproveitado inteiro. Falta a chegada: hoje ele surge pronto |
| Ordem do menu | Continuar (se houver jornada), Jogar, Santuário, Coleção, Configurações, Créditos, Sair (só no Windows) | Cobre o pedido. Para quem nunca jogou, "Jogar" passa a dizer "Novo jogo" |
| Volumes | Geral, música, efeitos, interface | Falta **ambiente**, e não há som de ambiente nenhum para controlar |
| Música | Um laço sintetizado que muda de tom por mundo. Um conjunto novo de instrumentos e temas (`instruments.ts`, `score.ts`) está pronto e fora do jogo, à espera da sessão de escuta | A abertura pode usar esses instrumentos sem trocar a música das partidas |
| Perfil | Versão 6, com envelope, soma de verificação, cópia de segurança e resgate de arquivo danificado | Cabe um campo novo com valor padrão, sem migração |
| Erros | Sem WebGL: texto claro. Falha repetida, perda de vídeo e segunda janela têm telas próprias | A abertura não cria outra: se falhar, vai para o menu |

## Material para filmar

Os seis mundos foram fotografados no jogo real, em câmera aberta. Montar um mundo custou entre 0,3 e 1,0 s nesta máquina sem placa de vídeo.
Isso define a técnica: o corte entre planos precisa de uma cobertura que se mova sem depender do processador principal.

## Universo (fonte: `docs/chronicles/LORE_BIBLE.md`)

A Trama é a matéria de tudo. Um rei pediu um abrigo e virou o abrigo do avesso: dobrou cinco lugares numa prisão e ficou no meio, junto da
única porta. Cada camada tem um guardião que não quis sair. O Lar é o bolso que a dobra esqueceu, e Kaizz mantém o fogo aceso.
Nada além disso foi usado.

## Riscos

1. Ficar preso numa animação. 2. Áudio dobrado ao pular. 3. Tranco visível ao montar um mundo. 4. Mexer no progresso do jogador. 5. Repetir a
abertura para quem só quer jogar. 6. Quem tem enjoo com movimento.
