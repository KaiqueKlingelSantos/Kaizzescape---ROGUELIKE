import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopBridge, WindowInfo } from '../../src/platform/desktop';

/** The only door between the page and the shell. Answers are immediate: the game saves while its page is closing. */
function saves(op: 'get' | 'set' | 'remove', key: string, value?: string): string | null {
  const r = ipcRenderer.sendSync('saves', op, key, value) as { value: string | null } | { error: string };
  if ('error' in r) throw new Error(r.error);
  return r.value;
}

let closing: (() => void) | null = null;
ipcRenderer.on('window:close', () => {
  try { closing?.(); } finally { ipcRenderer.send('window:done'); }
});

const bridge: DesktopBridge = {
  saves: {
    getItem: (key) => saves('get', key),
    setItem: (key, value) => { saves('set', key, value); },
    removeItem: (key) => { saves('remove', key); },
  },
  window: {
    info: () => ipcRenderer.sendSync('window:info') as WindowInfo,
    setFullscreen: (on) => ipcRenderer.send('window:fullscreen', on),
    setSize: (size) => ipcRenderer.send('window:size', size),
    onChange: (listener) => { ipcRenderer.on('window:changed', () => listener()); },
    onBlur: (listener) => { ipcRenderer.on('window:blur', () => listener()); },
    onClose: (listener) => { closing = listener; },
  },
  quit: () => ipcRenderer.send('quit'),
  log: (message) => ipcRenderer.send('log', message),
};

contextBridge.exposeInMainWorld('kzsDesktop', bridge);
