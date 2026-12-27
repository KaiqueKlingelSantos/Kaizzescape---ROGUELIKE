import type { ChapterText } from '../../types';

export const en: ChapterText = {
  subtitle: 'What fell out of the world when it was creased',
  pages: {
    discovery: {
      title: 'A Bedroom Without a House',
      body: [
        'It drifts past at walking pace. A bed, a rug, a wall with a coat on a hook. The lamp is on, and the pillow still holds the shape of a head.',
        'There is no house. The floorboards stop as if bitten. Behind the room there is nothing, in the exact sense, and it goes a long way down, and then it goes a long way up.',
      ],
      caption: 'Knocked before stepping aboard. It seemed right.',
    },
    past: {
      title: 'What Was Here Before',
      body: [
        'This page should tell what the Void was before the Folding. It was not.',
        'Take a cloth and fold it. Inside the crease there is a narrow place that belongs to neither side; you did not make it, and you could not point to it before. Every fold in the world has one of these. A king folded the world five times and never thought to ask where the creases went.',
      ],
    },
    corruption: {
      title: 'The Tear',
      body: [
        'Cloth that is folded in a hurry rips a little at the corners. Half a staircase came loose. A door did. Two chairs were pulled out of a kitchen where somebody had just said something.',
        'All of it fell in here, and it is still falling. It looks like floating because there is no ground for it to miss. The two chairs have stayed together the whole way.',
      ],
      caption: 'They face each other. Whatever was said, it was not finished.',
    },
    inhabitants: {
      title: 'Those Who Went On Without Themselves',
      body: [
        'If you are taken apart gently enough, you may not notice.',
        'A blast is still happening here, backwards, looking for the moment before it. An hour that would not end broke its glass and lets the sand fall up. There are Weavers whose thread was pulled, until only the gesture of weaving was left. And something round and patient eats lamps, because it remembers being one.',
      ],
    },
    guardian: {
      title: 'The Mender',
      body: [
        'In the Loomkeepers’ halls there was somebody who mended the coats, and never left a knot where the skin would feel it. That was all the Unraveler ever wanted to be known for.',
        'The first torn thing that drifted past had been sewn badly to begin with. To mend a seam you must open it. The Unraveler opened that one, saw how the next was made, and opened that one too.',
      ],
      caption: 'Everything taken apart here is numbered. Neatly. In order to be put back.',
    },
    omen: {
      title: 'The Unraveler',
      body: [
        'Those shears have never cut a thing they did not mean to mend. Mended so far: none.',
        'You were sewn in a hurry too, whoever did it. There is a loose thread at your collar, and the Unraveler cannot bear to leave it like that.',
      ],
      caption: 'A row of numbered hooks. The next one is empty, and about your height.',
    },
    two_chairs: {
      title: 'The Conversation',
      body: [
        'Between two torn walls there is a pocket where the falling is very slow. The kitchen chairs are here. On the seat of one, scratched with a fork, somebody has been keeping score: days, then years, then only dots.',
        'On the other lies a folded napkin with an answer on it, written small. I have not read it. It is addressed.',
      ],
      caption: 'I moved the chairs one hand closer. It is not much.',
    },
    cuff: {
      title: 'Number One',
      body: [
        'In the bottom of the sewing basket lay the only finished piece: a cuff, mended in five colors of thread, so finely that you find the seams with a fingertip and not with your eyes.',
        'It is not a cuff. It is a chart of the creases. Five of them, meeting in a hard little knot, and beside the knot, in chalk: do not cut. Then, underneath, smaller and later: yet.',
      ],
    },
    echo: {
      title: 'The One Who Turned Back',
      body: [
        'Failed escapes leave a memory. It turns out the other kind leaves something as well.',
        'It stood in the rift with your Loom on its arm, and behind it, for as long as the fight lasted, there was daylight. It had been outside. It had come back in, and it would not say why. When it came apart, the threads went on moving for a while, like a hand looking for another hand.',
      ],
    },
  },
  creatures: {
    'enemy.inverse_shard': 'An explosion on its way home. It would like you to stand where you were standing when it happened.',
    'enemy.light_devourer': 'It was a street lamp and was very good at it. It is only trying to get back to the right brightness.',
    'enemy.unthreaded_weaver': 'The robe remembers the lesson. If you see it mending the others, that is not magic, that is habit.',
    'enemy.broken_hourglass': 'Somebody once said, may this hour never end. It is doing its best, and hands out what it can spare.',
  },
  traces: {
    'trace.void.arrows': {
      title: 'This Way Down',
      text: 'Chalk arrows on a slab of floor, to mark which way is down. No two of them agree. Whoever drew them signed each one, with less and less conviction.',
    },
    'trace.void.slip': {
      title: 'Ready Thursday',
      text: 'A mender’s slip. One coat, torn at the cuff, no knots please, the owner has thin skin. Ready Thursday. Underneath, Thursday has been crossed out, very politely, four hundred times.',
    },
    'trace.void.spool': {
      title: 'The Other Blue',
      text: 'A spool of blue thread, never opened, turning slowly in the air. On the paper band the shop has written the color. A second hand has added: no, not this one.',
      own: '“I bought both, to be safe. I was going to say that it was their fault.”',
    },
    'trace.void.echo': {
      title: 'At Ten',
      text: 'A man sits on half a staircase with his hand out, toward a door that has drifted away. He is counting. At ten he will get up and go through it.',
      options: { count: 'Count with him', sit: 'Sit down beside him' },
      answers: { count: 'Ten, you say together. There is no door. He gets up and goes through it.', sit: 'He loses count and does not begin again. When you get up, the stair is warm on his side.' },
    },
    'trace.void.buttons': {
      title: 'A Tin of Buttons',
      text: 'Buttons, sorted by the coat they came from, a label for every coat. One small compartment has only a question mark. The button in it is a very good match for yours.',
    },
  },
};
