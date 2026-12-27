import type { ChapterText } from '../../types';

export const pt: ChapterText = {
  subtitle: 'Um coro, uma corda e um verso faltando',
  pages: {
    discovery: {
      title: 'O Sino Debaixo d’Água',
      body: [
        'Você ouve antes de ver a escada, e ouve com os dentes. Uma nota só, muito grave, que parece subir pela sola dos pés.',
        'Em algum lugar abaixo da água, um sino foi tocado uma vez, no dia em que o mundo foi dobrado. Ainda não acabou de soar. As velas nos degraus se inclinam para longe dele e voltam, como fazem as velas quando alguém respira por perto.',
      ],
      caption: 'Marca da água no nono degrau. Não saiu do lugar desde que cheguei.',
    },
    past: {
      title: 'Como se Faz um Morto Dormir',
      body: [
        'Aqui ninguém era enterrado. Os mortos eram ninados, e isso levava três noites. Cada família trazia um pedaço de metal, uma colher, uma fivela, para derreter nos sinos, e assim quem dormia escutava alguma coisa de casa.',
        'Os cantores também ganhavam túmulo quando chegava a vez: de pé, virados para o altar, caso faltasse uma voz.',
      ],
    },
    corruption: {
      title: 'Um Verso Antes',
      body: [
        'A canção terminava com um único toque do grande sino. Enquanto o som sumia, a pessoa adormecia de vez.',
        'Até o dia em que a água subiu no meio de uma estrofe. O Coro continuou cantando com ela nos joelhos, e depois nas costelas. O toque veio um verso antes da hora. Dez mil adormecidos ouviram o fim de uma canção que não tinha acabado, e se sentaram para perguntar.',
      ],
      caption: 'O hinário continua aberto. Duas páginas estão coladas.',
    },
    inhabitants: {
      title: 'Meio Acordados',
      body: [
        'Não é raiva. É o que qualquer um sente quando o acordam no meio.',
        'Um acólito segue acendendo velas sob um metro de água. Um carrilhão que perdeu o campanário pegou umas canelas emprestadas. E uma coisa ligeira corre entre as covas com um saco de últimas palavras alheias, levando cada uma ao ouvido para saber se é o verso que falta.',
      ],
    },
    guardian: {
      title: 'Quem Segura a Corda',
      body: [
        'Morvane amava o Coro e não sabia cantar. Entre quatrocentas vozes, é uma tristeza pequena, e por isso ficou com a corda do sino. Da corda se veem todos os rostos.',
        'Foi dali que Morvane viu a água chegar à primeira fila, onde ficavam as crianças. Quem toca o sino só pode fazer uma coisa por uma criança numa hora dessas: trazer o fim para mais perto.',
      ],
      caption: 'A corda está gasta em duas alturas. Uma delas é a de uma criança.',
    },
    omen: {
      title: 'O Sineiro Afogado',
      body: [
        'Desde então Morvane carrega o sino nas costas, para que ele nunca encoste no chão e se cale. Enquanto houver som, a canção ainda pode ser terminada.',
        'Falta um verso, e alguém que o cante. Morvane já ouviu a sua voz na escada.',
      ],
      caption: 'Na borda do sino há lugar para mais uma colher.',
    },
    vigil: {
      title: 'Duas Velas',
      body: [
        'Atrás da parede fica a sala onde o Coro fazia a vigília: duas irmãs, duas velas, uma noite por ano sem dormir.',
        'Brasa era a que se preocupava; Sebo, a que prometia. Cada uma jurou não se apagar antes da outra, e as duas cumprem a palavra há tanto tempo que quase nada sobrou delas além da palavra. No começo, ficaram felizes com a visita.',
      ],
      caption: 'Cera no chão, um palmo. Pegadas de duas pessoas que nunca se cruzam.',
    },
    last_line: {
      title: 'O Verso que Faltava',
      body: [
        'Pela primeira vez desde a Dobra, o sino parou. O silêncio foi tão grande que deu para ouvir a água.',
        'Aí, das paredes, lá de baixo, em pé e deitados, eles mesmos cantaram. Durou um fôlego e saiu bem desafinado. Amanhã Morvane vai estar com a corda na mão de novo, porque esta camada não tem outro sineiro. Mas os da primeira fila não acordaram mais.',
      ],
    },
  },
  creatures: {
    'enemy.crawler': 'Uma espinha que se levantou sem esperar o resto. Corte ao meio, e cada metade terá certeza de que é a da frente.',
    'enemy.lamplighter': 'Toda vela que ele acende está debaixo d’água. Não desanima: disseram que a família já estava chegando.',
    'enemy.echo_thief': 'Usa um rosto que alguém esqueceu. Leva o que consegue carregar e pede desculpas com a voz de um desconhecido.',
    'enemy.carillon': 'Os sinos de treino, onde as crianças aprendiam as notas. Toca até hoje o mesmo exercício e deixa falhas onde elas perdiam a conta.',
  },
  traces: {
    'trace.crypt.step': {
      title: 'Mais Alto, por Favor',
      text: 'Riscado com um prego, logo acima da linha da água: cantem mais alto, não ouço o fim. Embaixo, em outra letra e muito depois: ainda não tem.',
    },
    'trace.crypt.metal': {
      title: 'Do Que São Feitos os Sinos',
      text: 'A lista do que cada família trouxe para fundir. Uma fivela. Duas colheres. Uma chave de nada. Por último, o apito de um menino, e a pergunta dele: ainda vai apitar?',
    },
    'trace.crypt.register': {
      title: 'Uma Cela Marcada Vazia',
      text: 'O registro de um carcereiro, todas as linhas na mesma letra quadrada. Uma cela está marcada como vazia. A tinta dessa palavra ficou clara de tanto um polegar passar por cima.',
      own: '“Eu mantinha os livros em ordem. Essa é a única linha deles que não é verdade.”',
    },
    'trace.crypt.echo': {
      title: 'A Boca Aberta',
      text: 'Um velho cantor está parado com a boca aberta em uma nota. Saiu no meio de um verso, chegou até aqui e não sabe se deve voltar.',
      options: { note: 'Segurar a nota por ele', song: 'Dizer que o esperam' },
      answers: { note: 'Você segura, desafinando. Ele fecha a boca pela primeira vez desde que a água subiu, faz um aceno de colega e some.', song: 'Ele ajeita a gola e se vira. Os passos descem a escada. Soam molhados, e depois de um tempo não soam mais.' },
    },
    'trace.crypt.rope': {
      title: 'Uma Corda para Mãos Pequenas',
      text: 'Uma corda de treino, presa a nada, com um nó na altura do queixo de uma criança. Na parede de trás alguém contou as aulas. Foram muitas. Foram bem.',
    },
  },
};
