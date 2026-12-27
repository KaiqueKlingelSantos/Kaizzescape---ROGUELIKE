import type { ChapterText } from '../../types';

export const pt: ChapterText = {
  subtitle: 'A cidade que guardava uma lamparina para cada um',
  pages: {
    discovery: {
      title: 'A Lamparina que Não Apagou',
      body: [
        'Depois do portão há uma lamparina num galho, à altura de uma mão erguida. O óleo acabou antes de nascer qualquer pessoa hoje viva. Ela continua acesa.',
        'Atrás dela há outras. Centenas, algumas menores que uma ameixa, cada uma presa com um nó diferente. Cada uma foi pendurada por alguém na véspera de partir, com a certeza de que voltaria.',
      ],
      caption: 'Nó da terceira lamparina: de pescador, a dois dias de qualquer água.',
    },
    past: {
      title: 'Osmery',
      body: [
        'A cidade cresceu em volta de uma árvore porque a árvore chegou primeiro. Em Osmery, viajante dormia de graça com duas condições: pendurar uma lamparina e dizer em voz alta para onde ia.',
        'Se uma delas enfraquecia, os padeiros largavam o forno, a cidade inteira calçava as botas e ninguém voltava sem o dono. Em todos os seus anos, Osmery deixou de trazer quatro pessoas. Os nomes eram lidos toda manhã.',
      ],
    },
    corruption: {
      title: 'A Ordem',
      body: [
        'No dia em que o mundo foi dobrado, um rei parou em Osmery e escolheu pessoalmente os guardas das lamparinas. Disse a eles uma coisa só: cuidem de todos até eu voltar.',
        'Não disse quanto tempo. Eles ficaram de pé no primeiro inverno, e no nono. Veio o musgo, depois a casca. Nasceram árvores onde havia guardas, e até hoje ninguém avisou que eles podiam se sentar.',
      ],
      caption: 'Contei quarenta nesta estrada. Todos olham para fora.',
    },
    inhabitants: {
      title: 'O que a Cidade Ainda Faz',
      body: [
        'As pessoas se foram. Os hábitos ficaram, e arranjaram corpo.',
        'Os Espinhelos são a correria das crianças, sem as crianças. Os Esporistas fazem a ronda dos acendedores. O Bruto é um muro que nunca soube que a obra acabou. À noite uma voz oca lê quatro nomes, e alguma coisa com galhada sai para procurar.',
      ],
    },
    guardian: {
      title: 'O Machado',
      body: [
        'Thornveil era o último guarda acordado. Tinha descoberto por que ninguém conseguia ir embora: a árvore se lembrava de cada viajante, e aqui o que é lembrado fica.',
        'Então ele a derrubou, para que fossem esquecidos e pudessem ir para casa. Levou um ano. Quando ela caiu, tudo de que se lembrava precisou de outro lugar, e só restava uma coisa viva na clareira, ainda com o machado na mão.',
      ],
      caption: 'Os anéis param no ano da Dobra.',
    },
    omen: {
      title: 'O Guardião Enraizado',
      body: [
        'O coração atrás das costelas não é dele. Quando Thornveil o chama, a gaiola se abre, e todas as lamparinas de Osmery se inclinam na sua direção.',
        'Ele não está escondendo a saída de você. Está protegendo você da saída.',
      ],
      caption: 'A última lamparina de Osmery tem o seu nome. Foi acesa antes de você chegar.',
    },
    springhead: {
      title: 'A Nascente',
      body: [
        'Osmery tirava sua água de uma sala de que não falava a ninguém. Na borda, com a letra cuidadosa de um escrivão, estão os quatro viajantes que nunca foram encontrados.',
        'Embaixo há uma quinta linha, mais nova e malfeita, obra de dedos grossos. Não traz nome. Diz apenas: os guardas, todos nós, se alguém vier.',
      ],
      caption: 'A água é fria e não tem gosto de raiz.',
    },
    heart: {
      title: 'O que o Coração Guardou',
      body: [
        'Quando a gaiola se abriu de vez, o que saiu foi barulho. Portas. Colheres. Um cachorro, ao longe. Centenas de pessoas, uma depois da outra, dizendo para onde iam e a que horas voltavam para jantar.',
        'Então as raízes se fecharam sobre ele, devagar, como quem cobre alguém que dorme. Vão colocá-lo de pé outra vez; a floresta não sabe ficar sem guarda. Mas a estrada atrás dele continuou aberta.',
      ],
    },
  },
  creatures: {
    'enemy.thornling': 'Caça brincando de pega-pega. Quem ele encosta é o próximo, e ele nunca entendeu por que todos param de brincar.',
    'enemy.sporecaster': 'Para em cada poste da antiga rota e ergue as mãos para uma lamparina que não existe mais. O que ele acende no lugar sai flutuando.',
    'enemy.duskstalker': 'A ronda noturna de Osmery andava sem ser vista para não acordar ninguém. Este manteve o costume e perdeu o motivo.',
    'enemy.barkhide': 'Um pedaço do muro da cidade. Ele fecha brechas. Você está numa delas.',
    'enemy.shaman': 'Lê quatro nomes de uma lista e espera resposta. Outros começaram a responder.',
    'enemy.gloomwing': 'As mariposas vieram pelas lamparinas e ficaram algumas centenas de anos. Hoje acham que a luz é delas.',
    'enemy.bramblebomb': 'Uma semente que esperou demais para ser plantada. Decidiu que qualquer chão serve.',
    'enemy.lantern_stag': 'O grupo de busca. Encontra quem está para se apagar e o acende de novo, e nunca perguntou de que lado está.',
  },
  traces: {
    'trace.forest.tally': {
      title: 'Lá Vou Eu',
      text: 'Escrito a giz na pedra, na altura de uma criança: se é você quem conta, conte até cem e venha nos achar. Os risquinhos embaixo param no noventa e um.',
    },
    'trace.forest.ledger': {
      title: 'As Contas do Padeiro',
      text: 'Pães, pães, pães. E uma noite, em outra letra: fornos acesos, todo mundo na rua, a lâmpada duzentos e doze enfraqueceu. O pão queimou. Ninguém reclamou.',
    },
    'trace.forest.lamp': {
      title: 'A Lâmpada que Nunca Enfraqueceu',
      text: 'Uma lâmpada pequena, de chama firme. A etiqueta deveria dizer para onde ia o dono. Em vez disso há o desenho de uma estrela, e ao lado: atrás desta.',
      own: '“Pediram que eu dissesse em voz alta. Eu disse para a lâmpada. Achei que ela escutava melhor.”',
    },
    'trace.forest.echo': {
      title: 'Alguém que Esqueceu Para Onde',
      text: 'Uma mulher ergue uma lâmpada que não existe. Tenta lembrar o que disse, em voz alta, na noite antes de partir.',
      options: { way: 'Ensinar a saída', knot: 'Ajudar com o nó' },
      answers: { way: 'Ela repete duas vezes para não perder e sai depressa, como quem está atrasada para o jantar.', knot: 'Quatro mãos bastam. Ela dá um passo atrás para ver se ficou reta. Depois só resta o nó, e é um bom nó.' },
    },
    'trace.forest.chips': {
      title: 'Um Ano Bem Varrido',
      text: 'Lascas de madeira, varridas para um monte com todo o cuidado. Quem usava o machado parava toda tarde para limpar, para ninguém tropeçar.',
    },
  },
};
