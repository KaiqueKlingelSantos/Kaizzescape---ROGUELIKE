import type { ChapterText } from '../../types';

export const pt: ChapterText = {
  subtitle: 'O catálogo está completo. Favor parar de escrever',
  pages: {
    discovery: {
      title: 'Cuidado com a Frase',
      body: [
        'O terceiro degrau é feito de palavras. Leia em voz alta e ele aguenta o seu peso; leia mal e ele tem a delicadeza de balançar primeiro.',
        'Metade deste lugar está prestes a cair há mais tempo do que alguém contou. Uma coluna paira em quatro pedaços, na ordem certa. Mandaram que ficasse de pé, e quem mandou escrevia muito bem.',
      ],
      caption: 'Não corrija a ortografia da ponte.',
    },
    past: {
      title: 'Como se Escreve uma Porta',
      body: [
        'Outras escolas ensinam caligrafia. As academias ensinavam isto: no primeiro ano, uma colher; no segundo, uma porta. Quem conseguia passar por ela passava de ano.',
        'No último dia, cada aluno escrevia uma coisa que ninguém tinha escrito, e a biblioteca lhe dava uma gaveta com o nome dele. Havia uma professora, velhíssima já naquele tempo, que corrigia todo mundo e nunca usou tinta vermelha.',
      ],
    },
    corruption: {
      title: 'Completo',
      body: [
        'Aquilo que ainda pode crescer não tem dono. Por isso um rei pediu uma única palavra na capa, e o Arquivista, exausto depois de quarenta anos, a escreveu: completo.',
        'Daquela noite em diante, tudo o que fosse novo era erro. Primeiro corrigiram as páginas. Depois, os alunos. As gaiolas do salão são até confortáveis, têm almofada, e em cada uma há uma plaquinha de latão: pendente.',
      ],
      caption: 'Uma das gaiolas foi aberta por escrito. Pelo lado de dentro.',
    },
    inhabitants: {
      title: 'Os Funcionários Ficam até Tarde',
      body: [
        'Os leitores foram para casa, ou não foram. As ferramentas continuam de serviço.',
        'Uma luminária de leitura monta guarda e ficou exigente com quem merece ser iluminado. Um livro que queria saber tudo come os outros. Palavras caídas das frases vagam pelos corredores, prontas a entrar em qualquer uma que as aceite. O Escriba não tem rosto e anota o ditado dos seus passos.',
      ],
    },
    guardian: {
      title: 'Faltou uma Mão',
      body: [
        'Isto era o que o Arquivista amava: entregar o livro certo antes de a pessoa terminar de pedir.',
        'Sempre havia mais para arquivar. O Arquivista escreveu para si uma terceira mão, e ajudou. Depois, uma décima. Em algum ponto além da centésima, uma aluna passou a tarde inteira diante da mesa com uma pergunta, e todas as mãos escreviam, e nenhuma estava livre para lhe dar um livro.',
      ],
      caption: 'Pedido sem resposta: “alguma coisa sobre pássaros, por favor”.',
    },
    omen: {
      title: 'O Arquivista das Mil Mãos',
      body: [
        'Resta uma única página solta. Ela descreve uma pessoa que não está no catálogo, de pé neste salão, lendo.',
        'O Arquivista já procurou você em todas as gavetas. Para ser arquivado, basta ficar quieto.',
      ],
      caption: 'A sua gaveta está pronta. É das boas, perto da janela.',
    },
    footprints: {
      title: 'Pegadas no Teto',
      body: [
        'A sala escondida guarda o que o catálogo não teve coragem de queimar: o mapa de um litoral que se mexe, uma prova que só vale em certos dias. Cada coisa foi escondida de propósito, com a etiqueta errada, por alguém de letra muito bonita.',
        'Há poeira em tudo, até no chão. No teto, ela foi pisada. Pés descalços, sem pressa. Param em cima de cada estante.',
      ],
      caption: 'Arquivado em “Clima”. Tudo. Alguém estava protegendo isto aqui.',
    },
    open_hands: {
      title: 'Mãos sem Nada Dentro',
      body: [
        'Uma a uma, as mil mãos largaram as penas. Fez um barulho de chuva em telhado de papel. Depois, sem saber o que fazer, elas se abriram.',
        'Quando você voltar, estarão escrevendo outra vez; as estantes não conhecem outro bibliotecário. Mas, na sua saída, uma delas pegou alguma coisa do chão, tirou o pó e estendeu para você. Era o livro certo.',
      ],
    },
  },
  creatures: {
    'enemy.wandering_glyph': 'Uma palavra que perdeu a frase. Assume o sentido de qualquer coisa que a toque, e parece agradecer.',
    'enemy.prism_sentinel': 'Servia para ler mapas à noite. As paredes conhecem o costume dela e passam a luz adiante.',
    'enemy.bibliophage': 'Queria entender todos os livros e começou, com bom senso, pela primeira página. O que ele arranca aprende a voar.',
    'enemy.scribe': 'Não lhe pergunte nada. Ele escreve a pergunta no chão, e o chão responde.',
  },
  traces: {
    'trace.ruins.margin': {
      title: 'Quase',
      text: 'Uma conta gravada no mármore por alguém que estudava, e errada. Ao lado, em letra leve: quase. Olhe de novo a terceira linha, não há pressa.',
      own: '“De manhã estava certa. Nós fingimos que tinha sido fácil.”',
    },
    'trace.ruins.overdue': {
      title: 'Em Atraso',
      text: 'Livros não devolvidos. As onze últimas linhas são do mesmo título, para a mesma pessoa, um dia depois do outro: Como Sair de uma Sala. A biblioteca só tinha um exemplar.',
    },
    'trace.ruins.drawer': {
      title: 'Ver: Pássaros',
      text: 'A etiqueta de latão de uma gaveta. Anomalia. Cai para cima. Ver: pássaros. A gaveta está vazia, e embaixo da prateleira de cima há a marca de um pé descalço.',
      own: '“Era uma gaveta confortável. Eu li as dos dois lados.”',
    },
    'trace.ruins.echo': {
      title: 'A Mão Meio Erguida',
      text: 'Uma aluna chegou até a porta e voltou para perguntar só mais uma coisa. Está com a mão meio erguida. Faz muito tempo que espera com educação.',
      options: { ask: 'Perguntar o que ela quer', wait: 'Erguer a mão também' },
      answers: { ask: 'Algo sobre pássaros, por favor. Você não tem. Diz que vai procurar, e era isso que ela tinha vindo buscar.', wait: 'Ela olha para você, depois para a mesa vazia, e ri sem som. As duas mãos esperam juntas por um tempo. Depois sobra só a sua.' },
    },
    'trace.ruins.gloves': {
      title: 'Um Par Gasto',
      text: 'Um par de luvas brancas, finas nas pontas de tanto virar páginas para os outros. Em volta, centenas de ganchos com uma luva só em cada um. Essas parecem novas.',
    },
  },
};
