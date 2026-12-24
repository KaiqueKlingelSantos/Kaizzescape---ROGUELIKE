/** The few lines the shell itself may have to say, before or after the game can. */
const EN = {
  missing: 'Some game files are missing or damaged. Verify the installation in Steam, or install the game again. Your progress is safe.',
  held: 'Your save is there, but Windows did not let the game read it. Another program may be using it.',
  crashed: 'The game stopped unexpectedly. What was saved is safe; the run in progress was lost.',
  failed: 'The game could not start.',
  log: 'Details: {file}',
  retry: 'Try again', reopen: 'Reopen', close: 'Close',
};
const PT: typeof EN = {
  missing: 'Alguns arquivos do jogo estão ausentes ou danificados. Verifique a instalação na Steam ou instale o jogo de novo. Seu progresso está seguro.',
  held: 'Seu save existe, mas o Windows não deixou o jogo ler. Outro programa pode estar usando o arquivo.',
  crashed: 'O jogo parou de repente. O que foi salvo está seguro; a jornada em curso foi perdida.',
  failed: 'O jogo não conseguiu abrir.',
  log: 'Detalhes: {file}',
  retry: 'Tentar de novo', reopen: 'Reabrir', close: 'Fechar',
};

export function shellText(locale: string): typeof EN {
  return /^pt/i.test(locale) ? PT : EN;
}
