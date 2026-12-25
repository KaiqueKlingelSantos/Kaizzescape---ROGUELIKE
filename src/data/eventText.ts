/** Names and sentences of the events (data/events.ts), one record per language with the same keys. */
export interface EventText {
  name: string;
  /** What the prompt over the place says. */
  prompt: string;
  text: string;
  options: Readonly<Record<string, string>>;
}

const EN: Readonly<Record<string, EventText>> = {
  'event.shrine': {
    name: 'Blood-root Shrine', prompt: 'Make an offering',
    text: 'The bowl is split and the roots will not let it fall. They are thirsty, and they pay what they owe.',
    options: { offer: 'Offer your blood' },
  },
  'event.forest.lamp': {
    name: 'A Lamp for the Road', prompt: 'Look at the empty hook',
    text: 'A hook at shoulder height, worn bright by hands. The jar below it still holds oil, and coins nobody came back for.',
    options: { hang: 'Hang a lamp', coins: 'Take the coins' },
  },
  'event.forest.voice': {
    name: 'A Voice Calling Names', prompt: 'Listen',
    text: 'Behind the stones someone reads a list. After each name the voice waits, for exactly as long as an answer takes.',
    options: { answer: 'Answer to a name', give: 'Give it yours' },
  },
  'event.forest.stone': {
    name: 'A Stone for the Wall', prompt: 'Look at the wall',
    text: 'The wall stops at knee height. Beside it, a pile of things people gave when they had no stones left.',
    options: { leave: 'Leave a sigil', rest: 'Rest against it' },
  },
  'event.gate.forest': {
    name: 'The Held Door', prompt: 'Look at the roots',
    text: 'The roots hold the door the way a hand holds a sleeve.',
    options: { blood: 'Let them drink', fire: 'Burn them' },
  },
};

const PT: Readonly<Record<string, EventText>> = {
  'event.shrine': {
    name: 'Santuário de Raiz-Sangue', prompt: 'Fazer uma oferenda',
    text: 'A bacia está rachada e as raízes não a deixam cair. Elas têm sede, e pagam o que devem.',
    options: { offer: 'Oferecer seu sangue' },
  },
  'event.forest.lamp': {
    name: 'Uma Lâmpada para a Estrada', prompt: 'Examinar o gancho vazio',
    text: 'Um gancho na altura do ombro, polido por muitas mãos. O jarro embaixo ainda tem óleo, e moedas que ninguém voltou para buscar.',
    options: { hang: 'Pendurar uma lâmpada', coins: 'Levar as moedas' },
  },
  'event.forest.voice': {
    name: 'Uma Voz Chama Nomes', prompt: 'Escutar',
    text: 'Atrás das pedras alguém lê uma lista. Depois de cada nome a voz espera, exatamente o tempo de uma resposta.',
    options: { answer: 'Responder a um nome', give: 'Dar o seu' },
  },
  'event.forest.stone': {
    name: 'Uma Pedra para o Muro', prompt: 'Examinar o muro',
    text: 'O muro para na altura do joelho. Ao lado, uma pilha de coisas que as pessoas deram quando acabaram as pedras.',
    options: { leave: 'Deixar um sigilo', rest: 'Descansar encostado' },
  },
  'event.gate.forest': {
    name: 'A Porta Segurada', prompt: 'Examinar as raízes',
    text: 'As raízes seguram a porta como quem segura uma manga.',
    options: { blood: 'Deixar que bebam', fire: 'Queimar as raízes' },
  },
};

export const EVENT_TEXT: Readonly<Record<'en' | 'pt', Readonly<Record<string, EventText>>>> = { en: EN, pt: PT };
