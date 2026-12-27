import type { ChapterText } from '../../types';

export const en: ChapterText = {
  subtitle: 'The city that kept a lamp for everyone',
  pages: {
    discovery: {
      title: 'The Lamp That Stayed Lit',
      body: [
        'Past the gate, a lamp hangs from a branch at the height of a raised hand. Its oil ran out before anyone now living was born. It is still burning.',
        'There are more behind it. Hundreds, some no bigger than a plum, each tied with a different knot. Someone hung every one of them the night before they left, and expected to be back.',
      ],
      caption: 'Knot of the third lamp: a fisher’s hitch, two days from any water.',
    },
    past: {
      title: 'Osmery',
      body: [
        'The city was built around a tree because the tree was there first. Travelers slept free in Osmery on two conditions: hang a lamp, and say aloud where you are going.',
        'When a lamp dimmed, the bakers left their ovens, the whole city put on its boots, and nobody came home until its owner did. In all its years Osmery failed to bring back four people. Their names were read every morning.',
      ],
    },
    corruption: {
      title: 'The Order',
      body: [
        'On the day the world was folded, a king stopped at Osmery and chose its lamp wardens himself. He told them one thing: keep them safe until I come back.',
        'He did not say how long. They stood at their posts through the first winter, and the ninth. Moss came, then bark. Trees grew where wardens had been standing, and still nobody told them they could sit down.',
      ],
      caption: 'Counted forty along this road. All of them face outward.',
    },
    inhabitants: {
      title: 'What the City Still Does',
      body: [
        'The people are gone. Their habits stayed, and found bodies.',
        'Thornlings are the running of children, without the children. The Sporecasters walk the lamp-lighters’ round. The Barkhide is a wall that never heard the work was over. At night a hollow voice reads four names, and something with antlers goes out to look for them.',
      ],
    },
    guardian: {
      title: 'The Axe',
      body: [
        'Thornveil was the last warden awake. He had worked out why no one could leave: the tree remembered every traveler, and what is remembered here is kept.',
        'So he cut it down, to let them be forgotten and go home. It took him a year. When it fell, everything it remembered needed somewhere to go, and there was one living thing left in the clearing, still holding the axe.',
      ],
      caption: 'The rings stop at the year of the Folding.',
    },
    omen: {
      title: 'The Rootbound Warden',
      body: [
        'The heart behind his ribs is not his own. When he calls on it, the cage opens, and every lamp in Osmery leans toward him.',
        'He is not keeping the way out from you. He is keeping you from the way out.',
      ],
      caption: 'The last lamp in Osmery has your name on it. It was lit before you arrived.',
    },
    springhead: {
      title: 'The Springhead',
      body: [
        'Osmery drew its water from a room it told no one about. Cut into the rim, in the careful letters of a city clerk, are the four travelers who were never found.',
        'Below them is a fifth line, newer and badly made, the work of thick fingers. It has no name on it. It says only: the wardens, all of us, if somebody comes.',
      ],
      caption: 'The water is cold and has no taste of root.',
    },
    heart: {
      title: 'What the Heart Kept',
      body: [
        'When the cage opened for good, what came out was a noise. Doors. Spoons. A dog, somewhere. Several hundred people, one after the other, saying where they were going and when they would be home for supper.',
        'Then the roots closed over him, gently, the way you cover a sleeper. They will stand him up again; the forest does not know how to be without a warden. But the road behind him stayed open.',
      ],
    },
  },
  creatures: {
    'enemy.thornling': 'Hunts in games of tag. Whoever it touches is “it”, and it has never understood why they stop playing.',
    'enemy.sporecaster': 'Stops at every post on the old route and lifts its hands to a lamp that is not there. What it lights instead, drifts.',
    'enemy.duskstalker': 'Osmery’s night watch walked unseen so as not to wake anyone. This one has kept the habit and lost the reason.',
    'enemy.barkhide': 'A length of city wall. It closes gaps. You are standing in one.',
    'enemy.shaman': 'It reads four names from a list and waits for an answer. Others have begun to answer it.',
    'enemy.gloomwing': 'Moths came for the lamps and stayed for a few hundred years. They now consider the light theirs.',
    'enemy.bramblebomb': 'A seed that waited too long to be planted. It has decided that any ground will do.',
    'enemy.lantern_stag': 'The search party. It finds whoever is about to go out and lights them again, and has never once asked whose side they are on.',
  },
  traces: {
    'trace.forest.tally': {
      title: 'Ready or Not',
      text: 'Chalked on the stone at the height of a child: if you are it, count to a hundred and come and find us. The strokes underneath stop at ninety-one.',
    },
    'trace.forest.ledger': {
      title: 'The Baker’s Accounts',
      text: 'Loaves, loaves, loaves. Then one night in a different hand: ovens left lit, everyone out, lamp two hundred and twelve has gone dim. Bread burned. Nobody minded.',
    },
    'trace.forest.lamp': {
      title: 'The Lamp That Never Dimmed',
      text: 'A small lamp, burning steadily. Its tag should say where the owner was going. Instead there is a drawing of a star, and next to it: after this.',
      own: '“They asked me to say it aloud. I said it to the lamp. It seemed the better listener.”',
    },
    'trace.forest.echo': {
      title: 'Someone Who Forgot Where',
      text: 'A woman holds up a lamp that is not there. She has been trying to remember what she said, out loud, the night before she left.',
      options: { way: 'Tell her the way out', knot: 'Help her tie the knot' },
      answers: { way: 'She repeats it twice so as not to lose it, and leaves in a hurry, like someone late for supper.', knot: 'Four hands are enough. She steps back to see if it hangs straight. Then there is only the knot, and it is a good one.' },
    },
    'trace.forest.chips': {
      title: 'A Tidy Year',
      text: 'Wood chips, swept into a heap with great care. Whoever swung the axe stopped every evening to clean up, so that nobody would trip.',
    },
  },
};
