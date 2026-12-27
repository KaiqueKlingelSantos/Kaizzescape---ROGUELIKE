import type { ChapterText } from '../../types';

export const en: ChapterText = {
  subtitle: 'The catalogue is complete. Please stop writing',
  pages: {
    discovery: {
      title: 'Mind the Sentence',
      body: [
        'The third stair is made of words. Read them aloud and it takes your weight; read them badly and it is courteous enough to wobble first.',
        'Half of this place has been about to fall for longer than anyone has counted. A column hangs in four pieces, in order. It was told to stand, and whoever told it so wrote well.',
      ],
      caption: 'Do not correct the spelling on the bridge.',
    },
    past: {
      title: 'How to Write a Door',
      body: [
        'Other schools teach handwriting. The academies taught this: in the first year a spoon, in the second a door, and if you could walk through it you passed.',
        'On the last day every student wrote down one thing that nobody had ever written, and the library gave it a drawer with their name. There was a teacher here, very old even then, who marked everyone’s work and never once used red.',
      ],
    },
    corruption: {
      title: 'Complete',
      body: [
        'What can still be added to cannot be owned. So a king asked for a single word on the cover, and the Archivist, tired after forty years, wrote it: complete.',
        'From that evening on, anything new was a mistake. First they corrected the pages. Then the students. The cages in the great hall are quite comfortable, with a cushion in each, and carry a small brass label: pending.',
      ],
      caption: 'One of the cages has been written open. From the inside.',
    },
    inhabitants: {
      title: 'The Staff Stays Late',
      body: [
        'The readers went home, or did not. The tools are still on duty.',
        'A reading lamp stands guard and has become strict about who may be illuminated. A book that wanted to know everything eats the others. Words that fell out of their sentences wander the aisles, ready to join any that will have them. The Scribe has no face and takes dictation from your footsteps.',
      ],
    },
    guardian: {
      title: 'A Hand Short',
      body: [
        'What the Archivist loved was this: to hand someone the right book before they had finished asking for it.',
        'There was always more to file. The Archivist wrote a third hand, to keep up, and it helped. Then a tenth. Somewhere past the hundredth, a student stood at the desk for a whole afternoon with a question, and every hand was writing, and not one was free to give her a book.',
      ],
      caption: 'Request slip, unanswered: “something about birds, please”.',
    },
    omen: {
      title: 'The Archivist of a Thousand Hands',
      body: [
        'A single page is still loose. It describes a person who is not in the catalogue, standing in this hall, reading.',
        'The Archivist has looked for you in every drawer. To be filed, you have only to hold still.',
      ],
      caption: 'Your drawer is ready. It is a good one, near the window.',
    },
    footprints: {
      title: 'Footprints on the Ceiling',
      body: [
        'The hidden room is full of things the catalogue could not bear to burn: a map of a coast that moves, a proof that is true only on certain days. Each has been hidden on purpose, under a wrong label, by somebody with very good handwriting.',
        'Dust lies on everything, floor included. On the ceiling it has been walked in. Bare feet, unhurried. They stop above each shelf.',
      ],
      caption: 'Filed under Weather. All of it. Somebody was protecting these.',
    },
    open_hands: {
      title: 'Hands With Nothing in Them',
      body: [
        'One after another the thousand hands put down their pens. It made a noise like rain on a roof of paper. Then, not knowing what to do, they opened.',
        'They will be writing again by the time you come back; the shelves know of no other librarian. But as you left, one of them picked something up from the floor, dusted it, and held it out to you. It was the right book.',
      ],
    },
  },
  creatures: {
    'enemy.wandering_glyph': 'A word that has lost its sentence. It will take the meaning of whatever touches it, and it seems grateful.',
    'enemy.prism_sentinel': 'Meant for reading maps at night. The walls know its habits, and pass the light along.',
    'enemy.bibliophage': 'It wanted to understand every book, and began, reasonably, with the first page. What it tears out learns to fly.',
    'enemy.scribe': 'Ask it nothing. It will write the question on the floor, and the floor will answer.',
  },
  traces: {
    'trace.ruins.margin': {
      title: 'Nearly',
      text: 'A sum cut into the marble by a student, and wrong. Beside it, in a light hand: nearly. Look at the third line again, there is no hurry.',
      own: '“It was right by morning. We both pretended that it had been easy.”',
    },
    'trace.ruins.overdue': {
      title: 'Overdue',
      text: 'Books not returned. The last eleven entries are one title, borrowed by one person, a day apart: How to Leave a Room. The library had a single copy.',
    },
    'trace.ruins.drawer': {
      title: 'See: Birds',
      text: 'A brass label from a drawer. Anomaly. Falls upward. See: birds. The drawer is empty, and on the underside of the shelf above it there is the print of a bare foot.',
      own: '“It was a comfortable drawer. I read the ones on either side.”',
    },
    'trace.ruins.echo': {
      title: 'A Hand Half Raised',
      text: 'A student got as far as the door and came back to ask one more thing. She stands with her hand half raised. She has been polite about it for a very long time.',
      options: { ask: 'Ask what she needs', wait: 'Raise your hand too' },
      answers: { ask: 'Something about birds, please. You do not have it. You tell her that you will look, and that turns out to be what she came for.', wait: 'She looks at you, then at the empty desk, and laughs without a sound. You wait together for a while. Then it is only you.' },
    },
    'trace.ruins.gloves': {
      title: 'One Pair, Worn',
      text: 'A pair of white gloves, thin at the fingertips from turning pages for other people. Around it, hundreds of hooks with a single glove on each. Those are as good as new.',
    },
  },
};
