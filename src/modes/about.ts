import type { ModeId } from './mode';

export interface About {
  /** What this screen is, for someone who has never heard of it. */
  what: string;
  /** How to read the picture. */
  see: string;
  /** What sets it apart from the other screens. */
  unique: string;
  /** The idea it demonstrates. */
  shows: string;
  /** For the comparison table. */
  made: string;
  goal: string;
  tries: { text: string; preset?: string }[];
}

export const ABOUT: Record<ModeId, About> = {
  particles: {
    what: 'A dish of colored dots. Each color has a feeling about every other color: drawn to it, repelled by it, or indifferent. Those feelings are the only rules, and everything you see grows out of them.',
    see: 'Each color is a species. In the Attraction grid, find your row and read across: blue means “I move toward you”, red means “I move away”.',
    unique: 'The feelings do not have to be mutual. One color can chase another that is running away, which real forces never allow, and that is what keeps the dish in motion.',
    shows: 'How lifelike shapes, such as cells with skins, can come out of nothing but likes and dislikes.',
    made: 'Free-moving dots',
    goal: 'No',
    tries: [{ text: 'See layered cells build themselves', preset: 'Cells' }, { text: 'Drag up or down on any square of the grid to change one feeling' }, { text: 'Drag in the dish to pull particles together' }],
  },
  flock: {
    what: 'Hundreds of birds, each watching only its nearest neighbors. No bird leads and none can see the whole flock. This model, called boids, was made by Craig Reynolds in 1986 and has animated flocks in films ever since.',
    see: 'Each shape points where it is flying, and its color shows its heading. When the whole sky is one color, the flock has agreed on a direction.',
    unique: 'Its parts have a direction as well as a place, and they copy each other. A change made by one bird can ripple through the whole sky.',
    shows: 'How a crowd reaches agreement without a leader, and how suddenly that agreement can collapse.',
    made: 'Free-moving birds',
    goal: 'No',
    tries: [{ text: 'Send in the hawks', preset: 'Hawk' }, { text: 'Turn Matching off, then slowly back on', preset: 'Gnats' }, { text: 'Drag in the dish to call the birds, or hold Shift to scare them' }],
  },
  epidemic: {
    what: 'A crowd of people going about their day, and an illness passing between those who come close. Everyone is healthy, ill, or immune. Doctors have used this simple picture, called SIR, since 1927.',
    see: 'Large dots are ill, and the faint disc around them is how far it can jump. Small gray dots have recovered. Hollow dots are vaccinated.',
    unique: 'What happens here depends on who meets whom. Small changes in behavior, spread over a whole crowd, decide whether an outbreak fizzles or takes off.',
    shows: 'Why outbreaks explode, why they end, and how protecting some people protects the rest.',
    made: 'People in a crowd',
    goal: 'No',
    tries: [{ text: 'See how half a crowd can shield the rest', preset: 'Herd immunity' }, { text: 'Watch it return when immunity fades', preset: 'Waves' }, { text: 'Drag in the dish to vaccinate a ring around the first patients' }],
  },
  automata: {
    what: 'A grid of cells, like graph paper. Each cell is in one of a few states, and each step it looks at its neighbors to decide what to become. This is the family that includes Conway’s Game of Life.',
    see: 'Each color is a state, listed under States. The Rules read as sentences, and you can click any word in one to change it.',
    unique: 'You can rewrite the rules themselves, as plain sentences, and ask any cell to explain what it is about to do.',
    shows: 'How counting a few neighbors is enough for spirals, wildfires, and patterns that never repeat.',
    made: 'A grid of cells with states',
    goal: 'No',
    tries: [{ text: 'Meet the most famous one', preset: 'Game of Life' }, { text: 'Switch Tool to Inspect and click a cell to learn why it will change' }, { text: 'Paint in the dish while it runs' }],
  },
  sand: {
    what: 'A tray of tiny grains you can pour, grow, melt, and burn. Every grain follows a rule or two about the cells it touches. Rivers, dunes, and wildfires come from thousands of them at once.',
    see: 'Each square is one grain of one material. Pick a material under Pour to read what it does.',
    unique: 'It is the only screen made of materials. You build with your hands, and the grains react with each other: lava sets, water boils, vines grow.',
    shows: 'How piles, rivers, and wildfires come from grains that only know what they are touching.',
    made: 'A grid of materials',
    goal: 'No',
    tries: [{ text: 'Let lava run into the sea', preset: 'Volcano' }, { text: 'Cut a gap in a burning fuse', preset: 'Fuse' }, { text: 'Start with an empty tray and build a dam', preset: 'Empty tray' }],
  },
  chemistry: {
    what: 'Two chemicals share a dish. One is food. The other eats it to make more of itself, and is slowly washed away. That tug of war draws spots, stripes, and coral, and may be how animals get their markings.',
    see: 'Brightness shows how much of the growing chemical is in each place. Dark areas hold only food.',
    unique: 'There are no individuals at all, only amounts that spread and react. You can also see every possible recipe on one living map.',
    shows: 'How spots and stripes can draw themselves, an idea Alan Turing had about animal coats in 1952.',
    made: 'Smooth amounts on a grid',
    goal: 'No',
    tries: [{ text: 'Grow leopard spots', preset: 'Leopard' }, { text: 'Open Map of patterns to see every recipe at once' }, { text: 'Drag in the dish to add a new patch' }],
  },
  lenia: {
    what: 'The Game of Life made smooth. Cells hold any amount from empty to full, and they look at a wide, blurry neighborhood. The surprise is that some patterns hold together and swim.',
    see: 'Brightness shows how full each cell is. A blob is not an object that moves. It is a pattern rebuilt a little further along each step.',
    unique: 'It takes the hard-edged Game of Life and makes every part of it smooth. Its gliders look alive, and only a sliver of settings supports them.',
    shows: 'How a pattern can hold itself together and travel although nothing is being carried along.',
    made: 'Smooth amounts on a grid',
    goal: 'No',
    tries: [{ text: 'Crowd the pond and watch them collide', preset: 'Collision' }, { text: 'Nudge Tolerance down a hair and see how fragile life is' }, { text: 'Drag in the dish to paint, then watch most of it fade' }],
  },
  slime: {
    what: 'Thousands of blind crawlers that can only smell the trail left by others. They follow it, strengthen it, and end up building roads. Real slime mold, which has no brain, does something much like this.',
    see: 'Brightness shows the strength of the trail, not the crawlers themselves. The brightest spots are food.',
    unique: 'The crawlers never sense each other, only the trail left behind. The memory is in the ground and not in the walkers.',
    shows: 'How efficient road networks can form with no planner, by strengthening what is used and forgetting the rest.',
    made: 'Crawlers and their trails',
    goal: 'No',
    tries: [{ text: 'Watch them link up food', preset: 'Foraging' }, { text: 'Drag in the dish to add food and see the roads change' }, { text: 'Lower Fading and see old roads linger' }],
  },
  evolution: {
    what: 'A small world of creatures that eat, spend energy, and split in two. Children are slightly different from their parent. Nobody decides who is good: those that run out of energy die, and the rest have children.',
    see: 'Each body is one organism, drawn at its true size, and the small dots are food. Color shows whatever you choose under Color by. Click one to read its genes.',
    unique: 'Nothing keeps score. There is only food, energy, and death, so what counts as a good body is decided by the world and can change.',
    shows: 'How natural selection works, and how one population can split into two when a wall goes up.',
    made: 'Organisms with genes',
    goal: 'No, only survival',
    tries: [{ text: 'Set hunters loose', preset: 'Arms race' }, { text: 'Split the world with a wall and wait', preset: 'Divide' }, { text: 'Take control of one organism under You’re in it' }],
  },
  genetics: {
    what: 'A genetic algorithm: a way to solve problems by breeding answers. Here the problem is swimming to the food. Each swimmer is one attempt. The best attempts have children, and the next generation tries again.',
    see: 'Everyone starts at the same place and has one lifetime to reach the food. Swimmers of one color share an ancestor. Click one to see its parents and which genes came from each.',
    unique: 'Here there is a goal and a score, and every step of the breeding is open to view: who the parents were, which genes were passed on, and what mutated.',
    shows: 'How a genetic algorithm solves problems, and the ways it can fail.',
    made: 'Swimmers with a plan or a brain',
    goal: 'Yes, reach the food',
    tries: [{ text: 'Watch it work on an easy course', preset: 'Open water' }, { text: 'See it get stuck, and find out why', preset: 'The pocket' }, { text: 'Press +10 to skip ahead ten generations' }],
  },
  creatures: {
    what: 'Bodies made of joints and muscles that evolve to walk. The first ones are random tangles that mostly twitch. Whichever gets farthest has the most children, and over many generations something like a stride appears.',
    see: 'The bright body is the current leader and the faint ones are the rest of its generation. Muscles change color as they push and pull. Solid joints grip the ground, and hollow ones slide.',
    unique: 'Evolution designs the body itself, along with the way it moves. You can put champions from different generations on one track.',
    shows: 'How a working stride can be found by trial and selection, with no code for legs or walking.',
    made: 'Bodies of joints and muscles',
    goal: 'Yes, go far or jump high',
    tries: [{ text: 'Press +50, then Race the ancestors' }, { text: 'Breed for height, not distance', preset: 'Jumpers' }, { text: 'Lower the gravity', preset: 'On the moon' }],
  },
  lamps: {
    what: 'You choose only the first moment. Place a few living cells in the box, bring them to life, and the Game of Life does the rest. Somewhere along the way, life has to touch every lamp.',
    see: 'The dashed box is where your cells go. Rings are lamps, and they fill in once life reaches them. Crosses are thorns, and touching one ends the try. The faint trail shows everywhere life has been.',
    unique: 'The rules are no secret here. The hard part is seeing what follows from them, which nobody can do by formula. You have to know the patterns or play them out in your head.',
    shows: 'How a few cells can hold a journey, a collision, or an explosion, and how knowing the common patterns lets you plan with them.',
    made: 'Cells on a grid, and lamps',
    goal: 'Yes, 15 levels, a daily puzzle, and endless ones',
    tries: [{ text: 'Open the field guide to meet the glider, the pattern that walks' }, { text: 'After a miss, drag the timeline back to see where it went wrong' }, { text: 'Press Make a level and draw one for a friend' }],
  },
  rulebook: {
    what: 'A logic puzzle. The grid on the left follows rules with some entries missing. Watch what its cells do and fill in the rulebook.',
    see: 'Both grids start from the same cells. The left one follows the true rules and the right one follows yours, so the moment they part, one of your rules is wrong.',
    unique: 'It is exact. There is no luck and no guessing at numbers: every missing rule can be proven by looking at the right cell.',
    shows: 'How a scientist tests one idea at a time, by finding the case that settles it.',
    made: 'A grid of cells that live and die',
    goal: 'Yes, find every missing rule',
    tries: [{ text: 'Click a cell, then press Step to see what became of it' }, { text: 'Look for cells with a number of neighbors you have not seen yet' }, { text: 'Set a rule and see when the two grids part' }],
  },
  recipe: {
    what: 'A mixing puzzle. A pattern grows on the left from a recipe you cannot see. Set the sliders until yours grows the same way.',
    see: 'Color shows how much of the growing chemical is there. Both dishes start from the same drops, so a perfect recipe copies the target exactly.',
    unique: 'You can win by eye. Size, coverage, and the way ridges end each point to a different ingredient.',
    shows: 'How very different patterns can come from the same two chemicals in slightly different amounts.',
    made: 'Two chemicals on a grid',
    goal: 'Yes, match the pattern',
    tries: [{ text: 'Move one slider a long way first, to learn what it does' }, { text: 'A blank dish means too much removal or too little feed. A solid color means too little removal' }, { text: 'Get the coverage right, then the texture' }],
  },
  puzzle: {
    what: 'A detective game played with the Particles rules. The dish on the left follows rules you cannot see. Find them by watching how it behaves.',
    see: 'The left dish is the target and the right one is yours. Dashed squares in the grid are the unknown values. The two will never line up dot for dot, so compare how they clump, how fast they move, and who follows whom.',
    unique: 'It runs the other way round. Everywhere else you set rules and watch what happens. Here you see what happens and work out the rules.',
    shows: 'How to reason from behavior back to its cause, which is what scientists do.',
    made: 'Free-moving dots',
    goal: 'Yes, match the target',
    tries: [{ text: 'Start with puzzle 1, which has the fewest unknowns' }, { text: 'Adjust a dashed value, then press Compare dishes for a score. 85% or more solves it' }, { text: 'Stuck? A hint tells you whether one value should be higher or lower' }],
  },
};
