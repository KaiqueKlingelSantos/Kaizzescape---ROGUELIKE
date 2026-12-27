import type { ChapterText } from '../../types';

export const pt: ChapterText = {
  subtitle: 'Uma vigília com começo e sem fim',
  pages: {
    discovery: {
      title: 'Novecentas Camas Feitas',
      body: [
        'No alojamento, todas as camas estão feitas. Novecentas, com o cobertor esticado.',
        'Debaixo de cada uma há um par de botas cheias de poeira por dentro. Os soldados não levaram as botas quando entraram de serviço. Não precisavam mais. No alto da muralha o fogo azul da ronda está aceso, o óleo é novo, e em cada posto há uma armadura de pé, com as costas perfeitamente retas.',
      ],
      caption: 'As senhas ficam a giz, ao lado da porta. A de hoje foi trocada.',
    },
    past: {
      title: 'A Muralha que Nunca Caiu',
      body: [
        'Esta cidade nunca tinha sido tomada, e era insuportável por causa disso. Havia mercador que pagava a mais para ser sitiado aqui. Diziam que era um descanso.',
        'Nove Regentes governavam, e uma lei valia primeiro para eles: toda noite, cada um passava uma hora na muralha, no frio, de lança na mão. A nona hora era a pior e ia a sorteio. O filho do padeiro tinha licença para rir.',
      ],
    },
    corruption: {
      title: 'A Linha em Branco',
      body: [
        'Um rei que construía uma prisão precisava de um muro. Pediu aos Regentes que prolongassem a vigília. Até quando? Essa linha ele deixou em branco. Eles eram orgulhosos e assinaram, com sangue, como era costume.',
        'O sangue cumpre a palavra por mais tempo que as pessoas. A guarnição morreu nos postos, quase toda de velhice. Na troca da hora, as armaduras se levantaram.',
      ],
      caption: 'Nove assinaturas. A primeira é a mais firme.',
    },
    inhabitants: {
      title: 'Todos Presentes',
      body: [
        'Não há mais ninguém dentro das armaduras. O que as mantém de pé é a chamada.',
        'Os Escudeiros são pedaços do portão que saíram para receber quem estava batendo. O porta-estandarte foi pregado à bandeira, e perto dela os outros se endireitam. Uma máquina feita para cumprir uma única sentença anda pelo pátio, esperando que lhe digam que foi cumprida. As gárgulas escoavam chuva.',
      ],
    },
    guardian: {
      title: 'A Primeira Assinatura',
      body: [
        'Hemora era a castelã. Cuidava dos poços, da despensa e dos portões, e sabia o nome da mãe de cada recruta. Assinou primeiro, para que os outros tivessem vergonha de não assinar.',
        'Quando ficou claro que a vigília não teria fim, oito Regentes desceram da muralha. Ela chamou aquilo de deserção. Depois pegou a escala, riscou oito nomes e escreveu o próprio nas nove horas.',
      ],
      caption: 'A escala, ano desconhecido. Um só nome, em letra caprichada, nove vezes.',
    },
    omen: {
      title: 'A Castelã Carmesim',
      body: [
        'É a única aqui que ainda tem rosto. Ela o guarda para quem vier rendê-la, por educação.',
        'Vai querer ver como você se põe em guarda. Se for bom o bastante, a vigília é sua.',
      ],
      caption: 'O relatório de amanhã já está na mesa dela. Diz: sem novidades.',
    },
    outside: {
      title: 'Do Outro Lado do Muro',
      body: [
        'Uma porta estreita, tapada com tijolos às pressas, por este lado. Um deles sai, se você pedir com jeito. Esse tempo todo a guarnição ficou virada para cá, contra o que houvesse lá fora.',
        'Lá fora está o pátio. O mesmo: ali o poço, ali a bandeira. Alguém virou o lugar inteiro do avesso, e a vigília vem protegendo o castelo do castelo.',
      ],
      caption: 'Pus o tijolo de volta. Eu não saberia como contar a eles.',
    },
    relieved: {
      title: 'Rendida',
      body: [
        'Ela não caiu. Sentou-se no degrau mais baixo, como quem pensava naquele degrau havia muito tempo. Perguntou que horas eram. Ninguém sabia.',
        'As armaduras vão chamá-la de volta; não têm outra castelã. Mas no livro da guarda há uma linha que não estava lá, com a letra caprichada de sempre: rendida, por uma noite. E embaixo, sublinhado: dormi.',
      ],
    },
  },
  creatures: {
    'enemy.shieldbearer': 'Um portão tem paciência, mas não pode ir a lugar nenhum. Este pedaço achou isso injusto.',
    'enemy.gargoyle': 'Foi esculpida para cuspir a chuva longe do muro. Não chove desde a Dobra, e ela precisou procurar outra coisa.',
    'enemy.standard_bearer': 'Nunca na vida deu o primeiro golpe. Nem precisa: repare como os outros se comportam quando ele está olhando.',
    'enemy.executioner': 'Construído para um único homem, que foi perdoado. Ninguém teve coragem de avisar a máquina.',
  },
  traces: {
    'trace.citadel.names': {
      title: 'As Senhas',
      text: 'Uma embaixo da outra, as senhas da guarda, de muitos anos. Cada uma é um nome de mulher, e nenhum se repete. São os nomes das mães dos recrutas.',
    },
    'trace.citadel.lots': {
      title: 'O Sorteio',
      text: 'O copo em que os Regentes sorteavam a nona hora, a pior de todas. Os papéis ainda estão aqui, e são nove. No fim, os nove traziam o mesmo nome.',
    },
    'trace.citadel.bowl': {
      title: 'A Tigela que Nunca Encheu',
      text: 'Uma tigela do dízimo, esfregada até perder o desenho. Embaixo, riscado bem pequeno: continua vazia. Depois uma data, e as mesmas duas palavras, por quarenta dias.',
      own: '“Quarenta dias. Demorei para aprender. O desenho era muito bonito.”',
    },
    'trace.citadel.echo': {
      title: 'O Discurso',
      text: 'Um recruta está diante do portão, de meias, com uma trouxa embaixo do braço. Ensaia o que vai dizer ao sargento. Sempre para na mesma palavra.',
      options: { relieve: 'Dizer que a guarda acabou', word: 'Dar a ele a palavra' },
      answers: { relieve: 'Ele bate continência, mais por susto do que por hábito, e atravessa o portão fechado sem fazer barulho.', word: 'Casa, você diz. Ele experimenta uma vez, em voz alta, e descobre que não precisa do resto do discurso.' },
    },
    'trace.citadel.cups': {
      title: 'Duas Xícaras',
      text: 'Uma mesa pequena, posta para a troca da guarda. Duas xícaras. Uma foi lavada e devolvida ao lugar toda noite; a marca dela na madeira é funda. A outra nunca foi usada.',
    },
  },
};
