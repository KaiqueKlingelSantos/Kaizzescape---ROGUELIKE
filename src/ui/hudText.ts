import { t } from './i18n';

/** Kaizz's threads: how many lie on the floor and what they already took off the next recharge, each only when there is something to say. */
export function threadsLine(laid: number, cut: number): string {
  const percent = Math.round(cut * 100);
  return [laid > 0 ? t('hud.trait.threadsLaid', { n: laid }) : '', percent > 0 ? t('hud.trait.threadsCut', { cut: percent }) : ''].filter(Boolean).join(' · ');
}
