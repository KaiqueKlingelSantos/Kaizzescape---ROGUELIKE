import { expect, it } from 'vitest';
import { Autopilot } from '../src/dev/autopilot';
import { DT, makeWorld } from './helpers';

/**
 * The robot that plays the probes once spent ten minutes against a breakable object beside a chasm: pushed 10 cm back
 * every few steps, it never counted as stuck, and so never dashed through.
 */
it('the robot that jitters in place for two seconds dashes', () => {
  const w = makeWorld(4242), p = w.player, x = p.x;
  const bot = new Autopilot(w);
  let dashed = false;
  for (let i = 0; i < 120 && !dashed; i++) {
    p.x = x + (i % 2) * 0.1;
    dashed = bot.next(DT).dashPressed;
  }
  expect(dashed).toBe(true);
});
