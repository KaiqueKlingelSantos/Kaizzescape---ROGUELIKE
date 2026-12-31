import type { InstrumentId } from '../data/music';
import { renderInstrument } from './instruments';

/** Computes instruments away from the game's own thread, so that no frame waits for them. */
const port = self as unknown as { onmessage: ((e: MessageEvent<string>) => void) | null; postMessage(m: unknown, transfer: Transferable[]): void };
port.onmessage = (e) => {
  const [voice, midi] = e.data.split(':');
  const data = renderInstrument(voice as InstrumentId, Number(midi));
  port.postMessage({ key: e.data, data }, [data.buffer]);
};
