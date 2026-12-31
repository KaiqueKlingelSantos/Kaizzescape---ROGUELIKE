import { getEnemy, ENEMY_BY_ID, bossTitleOf } from './enemies';
import type { HearthVendor } from './hearth';

/**
 * What the bosses and the two keepers of the Hearth say (docs/quality-audit/VOZES.md). Short, written, never voiced;
 * nothing waits for them. Each line is `[English, Portuguese]`; the rules that choose one are in `narrative/voices.ts`.
 */
export type Line = readonly [en: string, pt: string];

export type BossMoment = 'meet' | 'again' | 'rematch' | 'phase2' | 'phase3' | 'snuffed' | 'relit' | 'fall' | 'win';

export interface BossVoice {
  lines: Readonly<Partial<Record<BossMoment, readonly Line[]>>>;
  /** Said at the start of the fight to someone the boss already knows. */
  heroes?: Readonly<Record<string, Line>>;
}

/** By the id of the boss's title (`bossTitleOf`), so that a pair speaks as one. */
export const BOSS_VOICES: Readonly<Record<string, BossVoice>> = {
  'enemy.warden': {
    lines: {
      meet: [['Nobody leaves without saying where. Where?', 'Ninguém sai sem dizer para onde. Para onde?']],
      again: [
        ['You slept somewhere warm, at least. Do it again.', 'Ao menos você dormiu num lugar quente. Faça isso de novo.'],
        ['I kept your lamp. I will keep you, too.', 'Guardei a sua lamparina. Guardo você também.'],
      ],
      rematch: [
        ['You did go. Did you send word? You did not.', 'Você foi. Mandou notícia? Não mandou.'],
        ['The roots forgot what you did. I did not.', 'As raízes esqueceram o que você fez. Eu não.'],
      ],
      phase2: [['Stay where I can count you.', 'Fique onde eu possa contar você.']],
      phase3: [['I cut it down once, so they could go home. Never again.', 'Eu a cortei uma vez, para que fossem para casa. Nunca mais.']],
      fall: [['Then go. Hang a lamp... where I can see it.', 'Então vá. Pendure uma lamparina... onde eu possa ver.']],
      win: [
        ['Sleep. Someone will come looking for you.', 'Durma. Alguém virá procurar você.'],
        ['There. One more who is safe.', 'Pronto. Mais uma pessoa a salvo.'],
      ],
    },
    heroes: {
      'char.orin': ['Your lamp never dimmed. I looked, every night.', 'A sua lamparina nunca enfraqueceu. Eu olhava, todas as noites.'],
      'char.brann': ['You locked the doors. I only stood in front of them.', 'Você trancou as portas. Eu só fiquei na frente delas.'],
    },
  },
  'enemy.morvane': {
    lines: {
      meet: [['Hush. They are one line away from sleep.', 'Silêncio. Falta um verso para eles dormirem.']],
      again: [
        ['You left before the end. So did the song.', 'Você saiu antes do fim. A canção também.'],
        ['Still awake? So are they.', 'Ainda sem dormir? Eles também.'],
      ],
      rematch: [
        ['You let the bell touch the ground. I picked it up.', 'Você deixou o sino tocar o chão. Eu o ergui de novo.'],
        ['Did you hear it, going out? The missing line?', 'Você ouviu, na saída? O verso que falta?'],
      ],
      phase2: [['The water has reached the children’s row.', 'A água chegou à fileira das crianças.']],
      phase3: [['This time I will not ring it early.', 'Desta vez não vou tocar antes da hora.']],
      fall: [['Is that... the last line?', 'É esse... o último verso?']],
      win: [
        ['There. Lie down. Somebody will sing.', 'Pronto. Deite. Alguém vai cantar.'],
        ['You will sit up to ask. They all do.', 'Você vai se levantar para perguntar. Todos se levantam.'],
      ],
    },
    heroes: { 'char.brann': ['You heard a lullaby down here once. Hum it for me.', 'Você ouviu um acalanto aqui embaixo. Cantarole para mim.'] },
  },
  'boss.wax_twins': {
    lines: {
      meet: [['Not before you, sister. — Nor I before you.', 'Não antes de você, irmã. — Nem eu antes de você.']],
      again: [
        ['The draught came back. — Hold my hand.', 'O vento voltou. — Segure a minha mão.'],
        ['Did you count? — I counted. Both of us.', 'Você contou? — Contei. Nós duas.'],
      ],
      rematch: [
        ['You put us out together. — That was kind.', 'Você nos apagou juntas. — Foi gentil.'],
        ['The vigil is not over. — Somebody still lies here.', 'A vigília não acabou. — Ainda há alguém deitado aqui.'],
      ],
      phase2: [['It is getting late. — Then burn.', 'Está ficando tarde. — Então queime.']],
      phase3: [['There is so little of us left. — Enough for the night.', 'Sobrou tão pouco de nós. — Dá para esta noite.']],
      snuffed: [['Sister? Sister. Take some of my flame.', 'Irmã? Irmã. Pegue um pouco da minha chama.']],
      relit: [['You see? I told you. — You did.', 'Viu? Eu disse. — Disse, sim.']],
      fall: [['Now? — Now.', 'Agora? — Agora.']],
      win: [['Lie still. — We will keep watch over this one, too.', 'Descanse. — Vamos velar por você também.']],
    },
  },
  'enemy.hemora': {
    lines: {
      meet: [['Have you come to relieve the watch? No? Then on guard.', 'Você veio render a guarda? Não? Então em guarda.']],
      again: [
        ['You left your post. They all do.', 'Você deixou o posto. Todos deixam.'],
        ['A better grip. Still late.', 'A mão melhorou. O horário, não.'],
      ],
      rematch: [
        ['You relieved me for one night. I slept badly.', 'Você me rendeu por uma noite. Dormi mal.'],
        ['The wall stood without me? I do not believe you.', 'A muralha ficou de pé sem mim? Não acredito.'],
      ],
      phase2: [['That was my hour. The other eight were theirs.', 'Essa foi a minha hora. As outras oito eram deles.']],
      phase3: [['Nine watches a night. I have stood every one.', 'Nove vigias por noite. Fiquei de pé em todas.']],
      fall: [['At last. The watch... is yours.', 'Enfim. A guarda... é sua.']],
      win: [
        ['Not you, then. I will write to your mother.', 'Não era você, então. Vou escrever à sua mãe.'],
        ['Rest. The wall will hold.', 'Descanse. A muralha aguenta.'],
      ],
    },
    heroes: {
      'char.vessa': ['You still have my coat. Good. It is cold out there.', 'Ainda tem o meu casaco. Ótimo. Lá fora faz frio.'],
      'char.brann': ['You laid your keys down. I never laid down mine.', 'Você largou as suas chaves. Eu nunca larguei as minhas.'],
    },
  },
  'enemy.archivist': {
    lines: {
      meet: [['You are not in the catalogue. Stand still.', 'Você não consta no catálogo. Não se mexa.']],
      again: [
        ['Returned. Late. There will be a note.', 'Devolução. Com atraso. Vai haver uma anotação.'],
        ['I left your page open. I do not know why.', 'Deixei a sua página aberta. Não sei por quê.'],
      ],
      rematch: [
        ['Second edition. The errors are the same.', 'Segunda edição. Os erros são os mesmos.'],
        ['I corrected the entry in which you won.', 'Corrigi o registro em que você vencia.'],
      ],
      phase2: [['You are writing in the margins. Stop.', 'Você está escrevendo nas margens. Pare.']],
      phase3: [['It is complete. It says so on the cover.', 'Está completo. Está escrito na capa.']],
      fall: [['Wait. I had... the right book for you.', 'Espere. Eu tinha... o livro certo para você.']],
      win: [
        ['There. In the right place.', 'Pronto. No lugar certo.'],
        ['See also: errors, brave.', 'Ver também: erros corajosos.'],
      ],
    },
    heroes: {
      'char.orin': ['That star was an error. I asked you to erase it.', 'Aquela estrela era um erro. Pedi que você a apagasse.'],
      'char.sefa': ['Your place is on the shelf. Under birds.', 'O seu lugar é na estante. Em aves.'],
      'char.ilune': ['You left a loose page, teacher. The drawer will not close.', 'Você deixou uma folha solta, professora. A gaveta não fecha.'],
    },
  },
  'enemy.unraveler': {
    lines: {
      meet: [['Hold still. There is a loose thread on you.', 'Não se mexa. Há um fio solto em você.']],
      again: [
        ['You again. Your hem came undone.', 'Você de novo. A sua barra se desfez.'],
        ['I marked where we stopped. The pin is still in.', 'Marquei onde paramos. O alfinete ainda está lá.'],
      ],
      rematch: [
        ['Somebody sewed me back. Badly.', 'Alguém me costurou de volta. Mal.'],
        ['You tore in a straight line. I was almost proud.', 'Você rasgou em linha reta. Quase tive orgulho.'],
      ],
      phase2: [['To mend a seam, one must open it.', 'Para consertar uma costura, é preciso abri-la.']],
      phase3: [['One more seam, and I will see how it was made.', 'Só mais uma costura, e vejo como foi feito.']],
      fall: [['Thursday. Tell them... it will be ready Thursday.', 'Quinta. Diga que... fica pronto na quinta.']],
      win: [
        ['There. All apart, and nothing lost.', 'Pronto. Tudo separado, nada perdido.'],
        ['I will put you back. I put everything back. Later.', 'Eu monto você de volta. Eu monto tudo de volta. Depois.'],
      ],
    },
    heroes: { 'char.kaizz': ['The blue. Two spools. I remember the order.', 'O azul. Dois carretéis. Eu me lembro da encomenda.'] },
  },
  'boss.hollow_sovereign': {
    lines: {
      meet: [['You came in by the only door. Who are you?', 'Você entrou pela única porta. Quem é você?']],
      again: [
        ['You told me who you were. I have used it up.', 'Você me disse quem era. Já gastei.'],
        ['Say your name again. Slowly, this time.', 'Diga o seu nome outra vez. Agora devagar.'],
      ],
      rematch: [
        ['I was somebody, for a moment. Do it again.', 'Fui alguém, por um momento. Faça de novo.'],
        ['The robe remembers you. It flinched.', 'O manto se lembra de você. Ele recuou.'],
      ],
      phase2: [['The crown fits. The robe fits. Who is missing?', 'A coroa serve. O manto serve. Quem está faltando?']],
      phase3: [['Give me one thread of you. Only one.', 'Me dê um fio seu. Um só.']],
      fall: [['Warm. It was... one warm room.', 'Quente. Era... uma sala quente, só isso.']],
      win: [
        ['I tried you on. You do not fit, either.', 'Provei você. Também não serve.'],
        ['Stay. Everyone stays.', 'Fique. Todos ficam.'],
      ],
    },
    heroes: {
      'char.kaizz': ['That name? I found it. It almost fits.', 'Esse nome? Eu o achei. Quase serve.'],
      'char.ilune': ['Your face is in the middle of this. Ask it to let me go.', 'O seu rosto está no meio disto. Peça a ele que me solte.'],
      'char.brann': ['Are the keys in order? They were always in order.', 'As chaves estão em ordem? Sempre estiveram.'],
    },
  },
  'enemy.echo': {
    lines: {
      meet: [['I got out. Then I turned round.', 'Eu saí. Depois me virei para trás.']],
      again: [
        ['I know how this run ends. I have been you.', 'Sei como esta jornada termina. Já fui você.'],
        ['That is my Loom you are holding.', 'Esse Tear na sua mão é meu.'],
      ],
      rematch: [
        ['Again? Somebody here never learns.', 'De novo? Alguém aqui não aprende.'],
        ['You keep winning and coming back. Which did you want?', 'Você vence e volta. Qual dos dois você queria?'],
      ],
      phase2: [['Now the way you did it last time.', 'Agora do jeito que você fez da última vez.']],
      phase3: [['Somebody has to stay. We agreed.', 'Alguém tem que ficar. Nós combinamos.']],
      fall: [['Go on, then. Do not turn round.', 'Vá, então. Não olhe para trás.']],
      win: [['I will tell them you got out.', 'Vou contar que você saiu.']],
    },
  },
};

/** The Hollow Sovereign's orders, and what it says to whoever it tries on. */
export const COURT_WORDS = {
  stay: ['Stay.', 'Fique.'],
  come: ['Come.', 'Venha.'],
  go: ['Out.', 'Fora.'],
  caught: ['Hold still. Let me see.', 'Não se mexa. Deixe eu ver.'],
  out: ['No. You do not fit, either.', 'Não. Também não serve.'],
  freed: ['Everyone leaves.', 'Todos vão embora.'],
} as const satisfies Record<string, Line>;

/** The voice of an enemy: its title's, or null for whoever is not a boss. */
export function voiceIdOf(enemyId: string | null | undefined): string | null {
  if (!enemyId || !ENEMY_BY_ID.has(enemyId)) return null;
  const id = bossTitleOf(getEnemy(enemyId)).id;
  return id in BOSS_VOICES ? id : null;
}

export interface KeeperVoice {
  first: readonly Line[];
  /** By the voice id of the boss that undid the hero in the last journey. */
  lostTo: Readonly<Record<string, Line>>;
  lost: readonly Line[];
  won: readonly Line[];
  /** Three defeats in a row, or more. */
  streak: readonly Line[];
  /** The last journey was a won Traversal. */
  escaped: readonly Line[];
  heroes: Readonly<Record<string, Line>>;
  soldOut: readonly Line[];
  poor: readonly Line[];
  bought: readonly Line[];
  idle: readonly Line[];
}

export const KEEPER_VOICES: Readonly<Record<HearthVendor, KeeperVoice>> = {
  forge: {
    first: [['Sit, if you like. The anvil does the talking here.', 'Sente, se quiser. Quem fala aqui é a bigorna.']],
    lostTo: {
      'enemy.warden': ['Bark in your sleeve. He means well. That is the trouble.', 'Casca na sua manga. Ele tem boa intenção. O problema é esse.'],
      'enemy.morvane': ['Ears still ringing? Mine too, and I never left.', 'O ouvido ainda zune? O meu também, e eu nem saí daqui.'],
      'boss.wax_twins': ['Wax on the boots. Leave it. It keeps the damp out.', 'Cera nas botas. Deixe. Segura a umidade.'],
      'enemy.hemora': ['A clean cut. She keeps her edge better than I keep mine.', 'Corte limpo. Ela cuida da lâmina melhor que eu.'],
      'enemy.archivist': ['Ink does not come out of steel. I have tried.', 'Tinta não sai do aço. Já tentei.'],
      'enemy.unraveler': ['Who undid these stitches? Good work. I never said so.', 'Quem desfez estes pontos? Trabalho bom. Eu não disse nada.'],
      'boss.hollow_sovereign': ['I hammer his thread all day. It never felt like anyone.', 'Bato no fio dele o dia todo. Nunca pareceu de ninguém.'],
      'enemy.echo': ['Lost to yourself, then. It happens more than people say.', 'Perdeu para si, então. Acontece mais do que contam.'],
    },
    lost: [
      ['Give it here. What got bent can be bent back.', 'Passe para cá. O que entortou, desentorta.'],
      ['You came back in one piece. I have worked with less.', 'Você voltou em uma peça só. Já trabalhei com menos.'],
    ],
    won: [
      ['Not a scratch on it. Did you use it at all?', 'Nem um risco. Você chegou a usar?'],
      ['That one held, then. Good. So did you.', 'Essa aguentou, então. Ótimo. Você também.'],
    ],
    streak: [['It is not the gear. It is not you, either. Eat something.', 'Não é o equipamento. Também não é você. Coma alguma coisa.']],
    escaped: [['You got out, and you came back here. I will not ask.', 'Você saiu, e voltou para cá. Não vou perguntar.']],
    heroes: {
      'char.kaizz': ['That blue thread of yours holds the roof up. I hammer around it.', 'Esse seu fio azul segura o teto. Eu martelo em volta dele.'],
      'char.brann': ['Those chains are good iron. Ugly, but good.', 'Essas correntes são de ferro bom. Feias, mas de ferro bom.'],
      'char.vessa': ['That coat was cut for somebody else. I could take it in.', 'Esse casaco foi cortado para outra pessoa. Posso ajustar.'],
      'char.orin': ['You watch the sky, I watch the floor. Nothing gets by.', 'Você vigia o céu, eu vigio o chão. Aqui não passa nada.'],
      'char.sefa': ['A hand on the bench while we talk. I like customers to stay down.', 'A mão na bancada, por favor. Gosto de freguesa que fica no chão.'],
      'char.ilune': ['Four hands, and you tied knots. What a smith you would make.', 'Quatro mãos, e só para dar nó. Que ferreira você daria.'],
    },
    soldOut: [['Nothing left to teach that metal. Go and wear it out.', 'Não tenho mais o que ensinar a esse metal. Vá gastá-lo.']],
    poor: [['Looking costs nothing. Buying costs what it says.', 'Olhar é de graça. Comprar custa o que está escrito.']],
    bought: [
      ['Done. It will be warm for an hour.', 'Pronto. Vai ficar morno por uma hora.'],
      ['Yours. Do not thank it. Use it.', 'É seu. Não agradeça. Use.'],
    ],
    idle: [
      ['Prison thread does not melt. It has to be convinced.', 'Fio de prisão não derrete. Tem que ser convencido.'],
      ['My first pair of grips? We do not talk about those.', 'O meu primeiro par de manoplas? Disso a gente não fala.'],
      ['If it squeaks, come back. If it sings, run.', 'Se ranger, volte. Se cantar, corra.'],
    ],
  },
  peddler: {
    first: [['A new face. I buy those too, but not today.', 'Cara nova. Também compro, mas hoje não.']],
    lostTo: {
      'enemy.warden': ['He asked where you were going, did he not? He asks everyone.', 'Ele perguntou para onde você ia, não foi? Pergunta a todo mundo.'],
      'enemy.morvane': ['You are humming. Stop before it sticks.', 'Você está cantarolando. Pare antes que pegue.'],
      'boss.wax_twins': ['Sisters. Never sell to one without selling to the other.', 'Irmãs. Nunca venda para uma sem vender para a outra.'],
      'enemy.hemora': ['She pays what she owes, that one. And what the others owe.', 'Aquela paga o que deve. E o que os outros devem.'],
      'enemy.archivist': ['I sold a book there once. It came back corrected.', 'Vendi um livro lá uma vez. Devolveram corrigido.'],
      'enemy.unraveler': ['Did you see a coat? I was promised one for Thursday.', 'Viu um casaco por lá? Me prometeram para quinta.'],
      'boss.hollow_sovereign': ['He asked who you were. I hope you did not say it for free.', 'Ele perguntou quem você é. Espero que não tenha dito de graça.'],
      'enemy.echo': ['That memory is yours. I could not sell it if I tried.', 'Essa lembrança é sua. Nem se eu quisesse conseguia vender.'],
    },
    lost: [
      ['An escape that failed. Do you know what that is worth?', 'Uma fuga que falhou. Você sabe quanto vale isso?'],
      ['Still hurts? Good. The fresh ones glow better.', 'Ainda dói? Ótimo. As frescas brilham mais.'],
    ],
    won: [
      ['A memory with an ending. Rare. I would keep it.', 'Uma lembrança com fim. Rara. Eu guardaria.'],
      ['You smell of somewhere else. Do not tell the jars.', 'Você está com cheiro de outro lugar. Não conte aos potes.'],
    ],
    streak: [['I put your jars on the same shelf, for company.', 'Pus os seus potes na mesma prateleira, para fazerem companhia.']],
    escaped: [['Out, and back again. For that one I would pay anything.', 'Saiu e voltou. Por essa eu pagava qualquer coisa.']],
    heroes: {
      'char.kaizz': ['You lost a name out there. If it turns up, I will hold it for you.', 'Você perdeu um nome por aí. Se aparecer, eu guardo.'],
      'char.brann': ['There is a lullaby in the third jar. I have not opened it.', 'Há um acalanto no terceiro pote. Não abri.'],
      'char.vessa': ['Sixty people at one supper, all silent. That jar is heavy.', 'Sessenta pessoas numa ceia, todas caladas. Esse pote pesa.'],
      'char.orin': ['I have a night sky, nearly new. One star too many, they said.', 'Tenho um céu noturno, quase novo. Disseram que sobra uma estrela.'],
      'char.sefa': ['Careful with that shelf. The light ones drift toward you.', 'Cuidado com a prateleira. Os potes leves vão na sua direção.'],
      'char.ilune': ['You would not want to hear his voice again. It stays at the back.', 'A voz dele você não quer ouvir de novo. Esse pote fica no fundo.'],
    },
    soldOut: [['You have cleaned me out. I will have to remember things myself.', 'Você levou tudo. Vou ter que me lembrar das coisas sozinha.']],
    poor: [['Empty pockets are honest pockets. Come back dishonest.', 'Bolso vazio é bolso honesto. Volte com o outro.']],
    bought: [
      ['A pleasure. I have already forgotten the price.', 'Foi um prazer. Já esqueci o preço.'],
      ['Take it. Somebody remembered where they had left it.', 'Leve. Alguém se lembrou de onde tinha deixado.'],
    ],
    idle: [
      ['Do not shake the jars. They were asleep.', 'Não chacoalhe os potes. Estavam dormindo.'],
      ['Everything here was someone’s. That is why it works.', 'Tudo aqui foi de alguém. É por isso que funciona.'],
      ['I never ask where an Echo comes from. They tell me anyway.', 'Nunca pergunto de onde vem um Eco. Eles me contam assim mesmo.'],
    ],
  },
};

/** On screen: at least this long, plus the time to read it; and how long it waits for the boss card to go. */
export const VOICE_TIME = { least: 2, lettersPerSecond: 15, afterIntro: 2.3, afterPhase: 1.5 } as const;
