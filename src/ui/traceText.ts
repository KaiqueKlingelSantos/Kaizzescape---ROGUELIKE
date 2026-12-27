import { getTrace, OWN, traceMark } from '../data/traces';
import type { EventText } from '../data/eventText';
import { biomeChapter } from '../narrative/chapters';
import type { TraceText } from '../narrative/types';
import { language, t, type StringKey } from './i18n';

/** The words of a trace (data/traces.ts) come from its world's chapter, on the spot as in the codex. */
export function traceText(id: string): TraceText {
  return biomeChapter(getTrace(id).biome)!.text[language()].traces![id];
}

/** What is added for how it was found: the hero's own words, or what the echo did with the answer. */
export function traceTail(id: string, mark: string): string | undefined {
  const text = traceText(id);
  return mark === OWN ? text.own : mark ? text.answers?.[mark] : undefined;
}

/** What the prompt over it says. */
export const tracePrompt = (id: string): string => t(`prompt.trace.${getTrace(id).kind}` as StringKey);

/** An echo as the event screen shows one. */
export function echoText(id: string): EventText {
  const text = traceText(id);
  return { name: text.title, prompt: tracePrompt(id), text: text.text, options: text.options! };
}

/** The codex's lines for it: null while it was never found. */
export function traceEntry(notes: readonly string[], id: string): { title: string; text: string; tail: string | null; whose: boolean } | null {
  const mark = traceMark(notes, id);
  if (mark === null) return null;
  const text = traceText(id);
  return { title: text.title, text: text.text, tail: traceTail(id, mark) ?? null, whose: getTrace(id).hero !== undefined && mark !== OWN };
}
