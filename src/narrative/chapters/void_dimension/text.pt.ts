import type { ChapterText } from '../../types';

export const pt: ChapterText = {
  subtitle: 'O que caiu do mundo quando ele foi vincado',
  pages: {
    discovery: {
      title: 'Um Quarto sem Casa',
      body: [
        'Ele passa flutuando, no ritmo de quem caminha. Uma cama, um tapete, uma parede com um casaco no gancho. O abajur está aceso, e o travesseiro ainda tem a forma de uma cabeça.',
        'Casa não há. As tábuas acabam como se tivessem sido mordidas. Atrás do quarto não existe nada, no sentido exato, e esse nada desce muito, e depois sobe muito.',
      ],
      caption: 'Bati antes de entrar. Pareceu o certo.',
    },
    past: {
      title: 'O que Havia Aqui Antes',
      body: [
        'Esta página deveria contar como era o Vazio antes da Dobra. Não era.',
        'Pegue um pano e dobre. Dentro do vinco existe um lugar estreito que não pertence a nenhum dos lados; não foi você quem fez, e antes ninguém saberia apontar para ele. Toda dobra tem um. Um rei dobrou o mundo cinco vezes e nunca se perguntou para onde iam os vincos.',
      ],
    },
    corruption: {
      title: 'O Rasgo',
      body: [
        'Pano dobrado às pressas rasga um pouco nos cantos. Meia escada se soltou. Uma porta também. Duas cadeiras foram arrancadas de uma cozinha onde alguém tinha acabado de dizer alguma coisa.',
        'Tudo isso caiu aqui e continua caindo. Parece flutuar porque não há chão para errar. As duas cadeiras vieram juntas o caminho inteiro.',
      ],
      caption: 'Estão de frente uma para a outra. A conversa não tinha terminado.',
    },
    inhabitants: {
      title: 'Os que Seguiram sem Si Mesmos',
      body: [
        'Quando desmontam alguém com bastante cuidado, a pessoa pode nem perceber.',
        'Há uma explosão que ainda acontece, de trás para a frente, à procura do instante anterior. Uma hora que não queria acabar quebrou o vidro e deixa a areia cair para cima. Há Tecelões de quem puxaram o fio até sobrar só o gesto. E uma coisa redonda e paciente come lâmpadas, porque se lembra de ter sido uma.',
      ],
    },
    guardian: {
      title: 'Quem Fazia os Remendos',
      body: [
        'Nos salões dos Guardiões do Tear alguém consertava os casacos e nunca deixou um nó onde a pele pudesse sentir. Era só por isso que o Desfiador queria ser lembrado.',
        'A primeira coisa rasgada que passou por aqui já tinha sido mal costurada. Para consertar uma costura é preciso abri-la. O Desfiador abriu aquela, viu como a seguinte era feita, e abriu a seguinte também.',
      ],
      caption: 'Tudo o que foi desmontado tem número. Bem escrito. Para poder voltar ao lugar.',
    },
    omen: {
      title: 'O Desfiador',
      body: [
        'Essa tesoura nunca cortou nada que não pretendesse remendar. Remendados até agora: nenhum.',
        'Você também foi costurado às pressas, seja lá por quem. Há um fio solto na sua gola, e o Desfiador não consegue deixar uma coisa dessas assim.',
      ],
      caption: 'Uma fila de ganchos numerados. O próximo está vazio e tem mais ou menos a sua altura.',
    },
    two_chairs: {
      title: 'A Conversa',
      body: [
        'Entre duas paredes rasgadas há um bolso onde se cai bem devagar. As cadeiras da cozinha estão aqui. No assento de uma, riscada com um garfo, alguém manteve a conta: dias, depois anos, depois só pontinhos.',
        'Na outra há um guardanapo dobrado com uma resposta, em letra miúda. Não li. Tem destinatário.',
      ],
      caption: 'Aproximei as cadeiras um palmo. Não é muito.',
    },
    cuff: {
      title: 'Número Um',
      body: [
        'No fundo do cesto de costura estava a única peça terminada: um punho de camisa, remendado com linha de cinco cores, tão fino que se acham as costuras com a ponta do dedo, e não com os olhos.',
        'Não é um punho. É um mapa dos vincos. São cinco e se encontram num nozinho duro. Ao lado dele, a giz: não cortar. E embaixo, menor e mais recente: ainda.',
      ],
    },
    echo: {
      title: 'Quem Deu Meia-Volta',
      body: [
        'Fuga que fracassa deixa uma lembrança. Pelo visto, a outra também deixa alguma coisa.',
        'Aquilo esperava na fenda com o seu Tear no braço e, enquanto durou a luta, havia luz do dia atrás dele. Tinha estado lá fora. Voltou para dentro e não quis dizer por quê. Quando se desfez, os fios ainda se mexeram por um tempo, como uma mão que procura outra.',
      ],
    },
  },
  creatures: {
    'enemy.inverse_shard': 'Uma explosão voltando para casa. Gostaria que você ficasse onde estava quando ela aconteceu.',
    'enemy.light_devourer': 'Era um poste de rua, e dos bons. Só está tentando voltar ao brilho certo.',
    'enemy.unthreaded_weaver': 'O manto ainda se lembra da lição. Se você a vir remendando os outros, não é magia: é costume.',
    'enemy.broken_hourglass': 'Alguém pediu, um dia, que esta hora não acabasse nunca. Ela faz o que pode e distribui o que sobra.',
  },
  traces: {
    'trace.void.arrows': {
      title: 'Para Baixo É Ali',
      text: 'Setas de giz em um pedaço de piso, para marcar onde fica o embaixo. Não há duas iguais. Quem desenhou assinou cada uma, com cada vez menos certeza.',
    },
    'trace.void.slip': {
      title: 'Pronto na Quinta',
      text: 'A ficha de um conserto. Um casaco, punho rasgado, sem nós, por favor, a pele de quem usa é fina. Pronto na quinta. Embaixo, quinta foi riscada, com muita educação, quatrocentas vezes.',
    },
    'trace.void.spool': {
      title: 'O Outro Azul',
      text: 'Um carretel de linha azul, nunca aberto, girando devagar no ar. Na cinta de papel a loja escreveu o nome da cor. Outra letra completou: não, este não.',
      own: '“Comprei os dois, por garantia. Eu ia dizer que a culpa foi da loja.”',
    },
    'trace.void.echo': {
      title: 'No Dez',
      text: 'Um homem está sentado em meia escada, com a mão estendida para uma porta que já foi embora. Está contando. No dez vai se levantar e passar por ela.',
      options: { count: 'Contar com ele', sit: 'Sentar ao lado dele' },
      answers: { count: 'Dez, vocês dizem juntos. Não há porta nenhuma. Ele se levanta e passa por ela.', sit: 'Ele perde a conta e não recomeça. Quando você se levanta, o degrau está morno do lado dele.' },
    },
    'trace.void.buttons': {
      title: 'Uma Lata de Botões',
      text: 'Botões, separados pelo casaco de onde vieram, uma etiqueta para cada casaco. Uma divisão pequena tem só um ponto de interrogação. O botão guardado ali combina muito bem com o seu.',
    },
  },
};
