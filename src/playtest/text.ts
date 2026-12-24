/**
 * Who receives the files, how to reach them and for how long they are kept. A person cannot agree to what is not said,
 * so the game does not ask (and records nothing) until the organizer fills this in: docs/playtest/PROTOCOLO.md §2.
 * Read at build time from `.env.playtest.local`, which Git ignores: a person's name and contact do not belong in the
 * repository. `npm run build:playtest` stops when they are missing (vite.config.ts).
 */
const ENV = import.meta.env as Record<string, string | undefined>;
export const ORGANIZER = { name: ENV.VITE_PLAYTEST_NAME ?? '', contact: ENV.VITE_PLAYTEST_CONTACT ?? '', retentionDays: Number(ENV.VITE_PLAYTEST_DAYS ?? 90) };

export function organizerReady(o: typeof ORGANIZER = ORGANIZER): boolean {
  return o.name.trim() !== '' && o.contact.trim() !== '' && o.retentionDays > 0;
}

/**
 * Everything the player reads about the playtest, for the i18n tables of the game (INTEGRATION.md §5). Changing what the
 * consent text promises means raising `CONSENT_VERSION` (consent.ts), so people who agreed to the old text are asked again.
 * Never "anonymous": whoever receives the file knows who sent it, so the data is pseudonymous (PRIVACY_AND_LGPD.md §3).
 */
export const PLAYTEST_EN = {
  'playtest.title': 'Playtest: may we record how you play?',
  'playtest.intro': 'This is a test version. With your permission, the game keeps notes on your sessions so the developer can find what is too hard, too easy or confusing. We are testing the game, not you.',
  'playtest.records': 'What is recorded: how long you play and pause; heroes, biomes, rooms and bosses; what hurts you; what you pick and unlock; victories and defeats; window size, graphics quality, language and type of control.',
  'playtest.never': 'What is never recorded: your name, email, voice, image, location, what you type, or anything outside the game. The file carries a random code instead of your name. Whoever receives the file from you may still know it is yours.',
  'playtest.where': 'Where it stays: only in this browser. The game sends nothing. If you choose to export the file and hand it over, it goes to {name}, who uses it only to improve the game and deletes it up to {days} days after the test round ends. Questions or deletion: {contact}.',
  'playtest.rights': 'It is optional and for people aged 18 or over. If you say no, the game plays exactly the same. In Settings → Gameplay you can turn recording off at any time, see what was recorded and erase it. Turning it off stops recording but does not erase: use “Erase playtest data” for that.',
  'playtest.accept': 'I am 18 or over and I agree',
  'playtest.decline': 'No, just play',
  'playtest.recording': 'Recording playtest',
  'playtest.recordingTip': 'This session is being recorded in this browser. Turn it off in Settings → Gameplay.',
  'playtest.problem': 'Playtest recording stopped (no storage space or an internal error). Your game is not affected.',
  'playtest.setting': 'Playtest recording',
  'playtest.group': 'Playtest group',
  'playtest.id': 'Your playtest code (no name attached): {id}',
  'playtest.view': 'See what was recorded',
  'playtest.export': 'Export playtest file',
  'playtest.exportEmpty': 'Nothing has been recorded yet.',
  'playtest.exported': 'File saved: {name}',
  'playtest.erase': 'Erase playtest data',
  'playtest.eraseConfirm': 'Erase every recorded session and your playtest code from this browser? If recording is on, it continues under a new code. Files you already handed over are not erased: ask {contact}. Your game progress stays.',
  'playtest.erased': 'Playtest data erased.',
  'playtest.turnedOff': 'Recording is off. What was already recorded was not erased: you can export it or erase it below.',
  'playtest.newParticipant': 'New participant (erases game progress)',
  'playtest.newParticipantConfirm': 'Start again for another person on this computer? The game progress is erased and the new person is asked first. Sessions already recorded are kept.',
} as const;

export const PLAYTEST_PT: Record<keyof typeof PLAYTEST_EN, string> = {
  'playtest.title': 'Playtest: podemos registrar como você joga?',
  'playtest.intro': 'Esta é uma versão de teste. Com a sua permissão, o jogo anota como foram suas sessões para o desenvolvedor descobrir o que está difícil demais, fácil demais ou confuso. Quem está em teste é o jogo, não você.',
  'playtest.records': 'O que é registrado: quanto tempo você joga e pausa; heróis, biomas, salas e chefes; o que machuca você; o que você escolhe e desbloqueia; vitórias e derrotas; tamanho da janela, qualidade gráfica, idioma e tipo de controle.',
  'playtest.never': 'O que nunca é registrado: seu nome, e-mail, voz, imagem, localização, o que você digita ou qualquer coisa fora do jogo. O arquivo leva um código sorteado no lugar do seu nome. Quem recebe o arquivo de você ainda pode saber que ele é seu.',
  'playtest.where': 'Onde fica: somente neste navegador. O jogo não envia nada. Se você decidir exportar e entregar o arquivo, ele vai para {name}, que o usa apenas para melhorar o jogo e o apaga até {days} dias depois do fim da rodada de testes. Dúvidas ou exclusão: {contact}.',
  'playtest.rights': 'É opcional e só para maiores de 18 anos. Se você disser não, o jogo funciona do mesmo jeito. Em Configurações → Jogabilidade você pode desligar o registro quando quiser, ver o que foi registrado e apagar. Desligar interrompe o registro, mas não apaga: para isso, use “Apagar dados do playtest”.',
  'playtest.accept': 'Tenho 18 anos ou mais e concordo',
  'playtest.decline': 'Não, só quero jogar',
  'playtest.recording': 'Registrando playtest',
  'playtest.recordingTip': 'Esta sessão está sendo registrada neste navegador. Desligue em Configurações → Jogabilidade.',
  'playtest.problem': 'O registro do playtest parou (sem espaço ou erro interno). Seu jogo não é afetado.',
  'playtest.setting': 'Registro do playtest',
  'playtest.group': 'Grupo do playtest',
  'playtest.id': 'Seu código de playtest (sem nome): {id}',
  'playtest.view': 'Ver o que foi registrado',
  'playtest.export': 'Exportar arquivo do playtest',
  'playtest.exportEmpty': 'Nada foi registrado ainda.',
  'playtest.exported': 'Arquivo salvo: {name}',
  'playtest.erase': 'Apagar dados do playtest',
  'playtest.eraseConfirm': 'Apagar deste navegador todas as sessões registradas e o seu código de playtest? Se o registro estiver ligado, ele continua com um código novo. Arquivos que você já entregou não são apagados: peça a {contact}. Seu progresso no jogo continua.',
  'playtest.erased': 'Dados do playtest apagados.',
  'playtest.turnedOff': 'O registro está desligado. O que já foi registrado não foi apagado: você pode exportar ou apagar abaixo.',
  'playtest.newParticipant': 'Novo participante (apaga o progresso)',
  'playtest.newParticipantConfirm': 'Recomeçar para outra pessoa neste computador? O progresso do jogo é apagado e a nova pessoa responde primeiro se aceita. As sessões já registradas são mantidas.',
};
