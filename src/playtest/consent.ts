/**
 * Consent to record (docs/playtest/SPEC.md §3): off until the player says yes. `unasked` is the absence of an answer and
 * is never written. A refusal is written, without any identifier, so the question is not repeated at every start.
 */
export type ConsentState = 'unasked' | 'granted' | 'declined';

/** Raise it when the consent text changes in substance: earlier answers then no longer count and the game asks again. */
export const CONSENT_VERSION = 1;

export interface ConsentRecord {
  state: 'granted' | 'declined';
  at: string;
  /** `CONSENT_VERSION` of the text that was answered. */
  text: number;
}

export function consentState(r: ConsentRecord | null): ConsentState {
  return r && r.text === CONSENT_VERSION ? r.state : 'unasked';
}

export function answer(state: ConsentRecord['state'], at: string): ConsentRecord {
  return { state, at, text: CONSENT_VERSION };
}

/** An answer read from storage, or null when it is missing or not one of ours. */
export function readConsent(v: unknown): ConsentRecord | null {
  const r = v as ConsentRecord | null;
  if (typeof r !== 'object' || r === null || (r.state !== 'granted' && r.state !== 'declined')) return null;
  return { state: r.state, at: typeof r.at === 'string' ? r.at : '', text: typeof r.text === 'number' ? r.text : 0 };
}
