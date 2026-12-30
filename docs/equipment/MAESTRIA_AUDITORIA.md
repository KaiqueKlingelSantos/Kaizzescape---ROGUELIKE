# Maestria de armas: auditoria do combate

Pedido "PROJECT ASCENSION II". Lida no código antes de mudar qualquer coisa. Os papéis do estúdio foram cumpridos em etapas por
uma só pessoa agente; **nenhum agente paralelo foi executado**.

## Como se ataca hoje
| Parte | Onde | Como funciona |
|---|---|---|
| Magia (ataque principal) | `sim/player.ts`, `sim/spells.ts` | o Tear lança sigilos; projéteis próprios, varridos em passos, sem motor de física |
| Golpe | `sim/gear.ts` | **instantâneo**: um teste de arco ou linha no quadro do botão; sem preparação, sem sequência |
| Ritmo | `ps.strikeCooldown` | um intervalo por categoria, dividido por velocidade de golpe |
| Animação | `render/heroAnimator.ts` | um clipe aditivo de 0,34 s, o mesmo para todas as armas |
| Arma | `render/strikeView.ts` | nas costas; aparece girando sozinha só durante a marca do golpe |
| Equilíbrio dos inimigos | `combat/damage.ts`, `World.staggerActor` | **já existe**: dano gasta equilíbrio; ao zerar, atordoa e corta o ataque. Chefes têm tempo próprio |
| Crítico, resistência, imunidade, guarda | `combat/damage.ts` | um caminho só para todo dano. Fica como está |
| Elementos | `combat/damage.ts` | todo pacote de dano pode levar elemento; reações saem daí |
| Pernas | `render/heroLegs.ts` | resolvidas por regra sobre o esqueleto. O mesmo cabe aos braços |

## Problemas
1. Todas as armas têm **o mesmo golpe** com formas e números diferentes. É o maior problema.
2. A arma não está na mão. Entre golpes, o herói parece desarmado.
3. A área de dano não acompanha a lâmina: tudo é atingido no mesmo instante.
4. Não há sequência, golpe carregado nem escolha de momento.
5. Cajado e grimório batem de perto. A identidade mágica está só nos números.
6. Falta peso: nenhuma arma troca velocidade por impacto. O projeto anterior recusou o machado por ser só número; com preparação,
   recuperação e equilíbrio ele passa a ter função própria.

## O que o sistema atual faz bem e continua
Caminho único de dano, projéteis, equilíbrio, atributos centralizados, virtudes das peças, traços dos heróis, loot, save. O golpe
**sem arma** continua idêntico. O sistema de golpe é trocado só na parte provada inadequada: forma única e instantânea.

## Mãos dos heróis
| Herói | Mão direita | Mão esquerda | Consequência |
|---|---|---|---|
| Kaizz | lançadeira | tear no antebraço | lançadeira vai para a cintura |
| Brann | chave do carcereiro | livre | chave vai para as costas |
| Vessa | agulha | fio | agulha vai para as costas, fio recolhido |
| Orin | livre | livro aberto | livro vai para a cintura quando a arma pede as duas mãos |
| Sefa | livre | livre | |
| Ilunë | livre (par de cima) | livre (par de cima) | par de baixo segue tecendo |

## Riscos
| Risco | Como se evita |
|---|---|
| Preparação parecer atraso | 0,02 a 0,07 s nos primeiros golpes; só machado e finalizações passam de 0,1 s |
| Segurar o botão deixar de repetir | segurar alterna golpe e golpe carregado, que se solta sozinho; com magia segurada, repete a sequência |
| Cajado à distância dominar | dano baixo, pouca mana devolvida, golpe carregado custa mana |
| Regressão sem arma | teste compara o golpe sem arma com o de antes |
| Custo de desenho | arma e peças vestidas: no máximo duas chamadas a mais |
