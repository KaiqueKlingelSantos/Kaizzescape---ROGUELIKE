import type { ChapterText } from '../../types';

export const en: ChapterText = {
  subtitle: 'A watch with a beginning and no end',
  pages: {
    discovery: {
      title: 'Nine Hundred Made Beds',
      body: [
        'In the barracks every bed is made. Blankets squared, nine hundred of them.',
        'Under each one stands a pair of boots with the dust lying thick inside. The soldiers did not take their boots when they went on duty. They did not need them. Up on the wall the blue watchfires are burning, the oil is fresh, and at each post stands a suit of armor with its back perfectly straight.',
      ],
      caption: 'The passwords are chalked by the door. Today’s has been changed.',
    },
    past: {
      title: 'The Wall That Never Fell',
      body: [
        'This city had never been taken, and it was unbearable about it. Merchants paid extra to be besieged here. It was said to be very restful.',
        'Nine Regents governed, and one law applied to them before anybody else: each stood an hour of every night on the wall, in the cold, holding a spear. They drew lots for the ninth hour, which was the worst. The baker’s boy was allowed to laugh at them.',
      ],
    },
    corruption: {
      title: 'The Blank Line',
      body: [
        'A king who was building a prison needed a wall. He asked the Regents to extend the watch. For how long? He left that line empty, and they were proud, and they signed it in blood because that was the custom.',
        'Blood keeps its word longer than people do. The garrison died at its posts, mostly of old age. At the change of the hour, the armor stood up.',
      ],
      caption: 'Nine signatures. The first is the steadiest.',
    },
    inhabitants: {
      title: 'All Present and Correct',
      body: [
        'Nobody is left inside the armor. It is roll call that holds it together.',
        'The Shieldbearers are lengths of the gate, gone out to meet whatever was knocking. The bannerman is nailed to his flag, and the others stand taller beside it. A machine built to carry out one sentence walks the yard, waiting to be told that it was carried out. The gargoyles used to drain rain.',
      ],
    },
    guardian: {
      title: 'The First Signature',
      body: [
        'Hemora was the castellan. She looked after the wells, the pantry and the gates, and knew the name of every recruit’s mother. She signed first, so that the others would be ashamed not to.',
        'When it became clear that the watch would not end, eight Regents came down from the wall. She called it desertion. Then she looked at the roster, crossed out eight names, and wrote her own in all nine hours.',
      ],
      caption: 'The roster, year unknown. One name, very neat, nine times.',
    },
    omen: {
      title: 'The Crimson Castellan',
      body: [
        'She is the only one here who still has a face. She keeps it for whoever comes to relieve her, as is polite.',
        'She will want to see how you stand. If you are good enough, the watch is yours.',
      ],
      caption: 'Tomorrow’s report is already on her table. It says: nothing to report.',
    },
    outside: {
      title: 'Outside the Wall',
      body: [
        'A narrow door, bricked up from this side, in a hurry. One brick comes out if you ask it nicely. For all these years the garrison has faced this way, against whatever is beyond.',
        'Beyond is the courtyard. The same one; there is the well, there is the banner. Someone turned the whole place inside out, and the watch has been guarding the castle from the castle.',
      ],
      caption: 'I put the brick back. I would not know how to tell them.',
    },
    relieved: {
      title: 'Relieved',
      body: [
        'She did not fall. She sat down, on the lowest step, like someone who has been thinking about that step for a long time. She asked what hour it was. Nobody knew.',
        'The armor will call her back; it has no other castellan. But the log has a line in it that was not there before, in her own neat hand: relieved, one night. And under it, underlined: slept.',
      ],
    },
  },
  creatures: {
    'enemy.shieldbearer': 'A gate is patient, but it cannot go anywhere. This piece found that unfair.',
    'enemy.gargoyle': 'It was carved to spit rain clear of the wall. There has been no rain since the Folding, and it has had to look for something else.',
    'enemy.standard_bearer': 'It has never struck the first blow in its life. It does not need to; look at how the others behave when it is watching.',
    'enemy.executioner': 'Built for one man, who was pardoned. Nobody had the heart to tell the machine.',
  },
  traces: {
    'trace.citadel.names': {
      title: 'The Passwords',
      text: 'One under the other, the passwords of the watch, going back years. Each is a woman’s name, and none is used twice. They are the names of the recruits’ mothers.',
    },
    'trace.citadel.lots': {
      title: 'Drawing Lots',
      text: 'The cup from which the Regents drew for the ninth hour, the worst one. The slips are still here, nine of them. By the end, all nine had the same name on them.',
    },
    'trace.citadel.bowl': {
      title: 'A Bowl That Never Filled',
      text: 'A tithe bowl, scrubbed until the pattern came off. Scratched underneath, very small: still empty. Then a date, and the same two words again, for forty days.',
      own: '“Forty days. I was a slow learner. It was a very pretty pattern.”',
    },
    'trace.citadel.echo': {
      title: 'The Speech',
      text: 'A recruit stands at the gate in his socks, with a bundle under his arm. He is practicing what he will tell the sergeant. He always stops at the same word.',
      options: { relieve: 'Tell him his watch is over', word: 'Give him the word' },
      answers: { relieve: 'He salutes, mostly out of surprise, and walks out through the closed gate without making a sound.', word: 'Home, you say. He tries it once, aloud, and finds that he does not need the rest of the speech.' },
    },
    'trace.citadel.cups': {
      title: 'Two Cups',
      text: 'A small table, laid for the change of the watch. Two cups. One has been washed and put back every night; the ring it left in the wood is deep. The other has never been used.',
    },
  },
};
