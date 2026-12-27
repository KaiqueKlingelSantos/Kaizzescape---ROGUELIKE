import type { ChapterText } from '../../types';

export const en: ChapterText = {
  subtitle: 'A choir, a rope, and one line missing',
  pages: {
    discovery: {
      title: 'The Bell Under the Water',
      body: [
        'You hear it before you see the stairs, and you hear it with your teeth. One note, very low, that seems to come up through the soles.',
        'Somewhere below the waterline a bell was struck, once, on the day the world was folded. It has not finished ringing. The candles on the steps lean away from it and back again, as candles do when somebody breathes.',
      ],
      caption: 'Waterline at the ninth step. It has not moved since I arrived.',
    },
    past: {
      title: 'How to Put the Dead to Sleep',
      body: [
        'Nobody was buried here. They were sung to sleep, and it took three nights. Every family brought some piece of metal, a spoon, a buckle, to be melted into the bells, so that the sleeper would hear a thing from home.',
        'The singers were given graves of their own when their turn came, standing up and facing the altar, in case they were needed for a part.',
      ],
    },
    corruption: {
      title: 'One Line Early',
      body: [
        'The song closed with a single stroke of the great bell. While it faded, the sleeper went under for good.',
        'Then came the day the water rose from below, in the middle of a verse. The Choir sang on with it at their knees, and at their ribs. The stroke fell one line early. Ten thousand sleepers heard the end of a song that had not ended, and sat up to ask.',
      ],
      caption: 'The hymnal is still open. Two pages are stuck together.',
    },
    inhabitants: {
      title: 'Half Awake',
      body: [
        'They are not angry. They are what anyone is when woken in the middle.',
        'An acolyte goes on lighting candles under four feet of water. A tower of small bells, short of a belfry, has borrowed some shinbones. Something quick runs between the graves with a sack of other people’s last words, holding each one up to its ear to hear if it is the missing line.',
      ],
    },
    guardian: {
      title: 'Whoever Holds the Rope',
      body: [
        'Morvane loved the Choir and could not sing. In four hundred voices that is a small sorrow, and Morvane was given the rope instead. From the rope you can see every face.',
        'So it was Morvane who saw the water reach the front row, where the children stood. A bellringer can do one thing for a child in a song like that: bring the end closer.',
      ],
      caption: 'The rope is worn thin at two heights. One of them is a child’s.',
    },
    omen: {
      title: 'The Drowned Bellringer',
      body: [
        'Morvane has carried the bell ever since, so that it never touches the ground and goes quiet. While it sounds, the song can still be finished.',
        'All that is missing is one line, and somebody to sing it. Morvane has heard your voice on the stairs.',
      ],
      caption: 'There is room on the rim for one more spoon.',
    },
    vigil: {
      title: 'Two Candles',
      body: [
        'Behind the wall is the room where the Choir kept its vigil: two sisters, two candles, one night each year without sleep.',
        'Ember was the one who worried and Tallow was the one who promised. Each swore not to go out before the other, and each has been keeping her word for so long that there is very little left of them except the word. They were glad of the company, at first.',
      ],
      caption: 'Wax on the floor, a hand deep. Footprints of two people, never crossing.',
    },
    last_line: {
      title: 'The Missing Line',
      body: [
        'For the first time since the Folding, the bell stopped. It was so quiet that the water could be heard.',
        'And then, from the walls, from below, standing and lying down, they sang it themselves. It took no more than a breath, and it was badly out of tune. By morning Morvane will be holding the rope again, since the layer has no other bellringer. But the ones in the front row did not wake.',
      ],
    },
  },
  creatures: {
    'enemy.crawler': 'A spine that got up without waiting for the rest. Cut it in two and both halves are certain they are the one in front.',
    'enemy.lamplighter': 'Every candle it lights is under water. It is not discouraged; it was told the family would be here soon.',
    'enemy.echo_thief': 'Wears a face that somebody left behind. It takes what it can carry and apologizes in a stranger’s voice.',
    'enemy.carillon': 'The practice bells, where children learned the notes. It still plays the same exercise and still leaves gaps where they used to lose count.',
  },
  traces: {
    'trace.crypt.step': {
      title: 'Louder, Please',
      text: 'Scratched with a nail, just above the waterline: sing louder, I cannot hear the end. Below it, in another hand and much later: there isn’t one yet.',
    },
    'trace.crypt.metal': {
      title: 'What the Bells Are Made Of',
      text: 'A list of what each family brought to be melted. A buckle. Two spoons. A key to nothing. Last of all, a boy’s whistle, and his question: will it still work?',
    },
    'trace.crypt.register': {
      title: 'One Cell Marked Empty',
      text: 'A jailer’s register, every line in the same square hand. One cell is marked empty. The ink of that word has been rubbed pale by a thumb, over and over.',
      own: '“I kept very good books. That is the only line in them that is not true.”',
    },
    'trace.crypt.echo': {
      title: 'The Open Mouth',
      text: 'An old singer stands with his mouth open on a note. He walked out in the middle of a verse, got this far, and cannot decide whether to go back.',
      options: { note: 'Hold the note for him', song: 'Tell him they are waiting' },
      answers: { note: 'You hold it, badly. He closes his mouth for the first time since the water rose, nods to you as to a colleague, and is gone.', song: 'He straightens his collar and turns round. His steps go down the stairs. They sound wet, and after a while they do not.' },
    },
    'trace.crypt.rope': {
      title: 'A Rope for Small Hands',
      text: 'A practice rope, tied to nothing, with a knot at the height of a child’s chin. On the wall behind it somebody kept count of the lessons. There were many. They went well.',
    },
  },
};
