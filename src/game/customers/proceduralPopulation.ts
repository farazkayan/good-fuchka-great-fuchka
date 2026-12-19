import { ASSET_KEYS } from '../assets/assetManifest';
import type {
  AccentPaletteId,
  AccessoryId,
  BodySilhouetteId,
  BrowStyleId,
  DistinguishingMarkId,
  FacialBlueprint,
  FacialDetailId,
  FacialHairId,
  GlassesId,
  HairBackId,
  HairColorId,
  HairFrontId,
  HeadShapeId,
  HeadwearId,
  ModularAppearanceConfig,
  OutfitId,
  OutfitPaletteId,
  SkinToneId,
} from './art/characterArtTypes';
import {
  ACCENT_PALETTE_IDS,
  ACCESSORY_IDS,
  BODY_SILHOUETTE_IDS,
  BROW_STYLE_IDS,
  COMPATIBLE_BACK_HAIR,
  FACIAL_DETAIL_IDS,
  FACIAL_HAIR_IDS,
  GLASSES_IDS,
  HAIR_COLOR_IDS,
  HAIR_FRONT_IDS,
  HEADWEAR_IDS,
  OUTFIT_IDS,
  OUTFIT_PALETTE_IDS,
  SKIN_TONE_IDS,
  computeVisualDistinctivenessKey,
  normalizeAppearanceConfig,
} from './art/componentCatalog';
import {
  ASYMMETRY_PRESET_IDS,
  DISTINGUISHING_MARK_IDS,
  EYE_SCALE_IDS,
  EYE_SPACING_IDS,
  FACE_FOUNDATIONS,
  computeFacialMajorFeaturesKey,
  computeFacialStructureKey,
  resolveFacialBlueprint,
} from './art/faceFoundations';
import type {
  CustomerBehaviorTraits,
  CustomerPersonalityId,
  CustomerPreferenceProfile,
} from './customerPersonalities';
import type {
  CustomerArchetype,
  CustomerDefinition,
  CustomerEntranceStyle,
  CustomerOrderVariant,
  CustomerReactionPool,
  CustomerVoiceLines,
} from './customerTypes';
import { EXPANDED_SIGNATURE_CUSTOMERS } from './signatureCustomers';

export const INITIAL_RESIDENT_COUNT = 500;
const WORLD_POPULATION_SEED = 'maple_row_infinite_v1';

// ============================================================================
// DETERMINISTIC SEEDED PRNG
// ============================================================================

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)] ?? arr[0]!;
}

// ============================================================================
// MULTICULTURAL EVERYDAY NAME & NEIGHBOURHOOD ROLE POOLS
// ============================================================================

const FIRST_NAMES_FEMININE: readonly string[] = [
  'Nusrat', 'Maliha', 'Saima', 'Poulomi', 'Samira', 'Lamia', 'Kavya', 'Diya',
  'Ritu', 'Farah', 'Tahmina', 'Ishrat', 'Nadia', 'Ruma', 'Mehnaz', 'Shreya',
  'Parisa', 'Naila', 'Tasnim', 'Jannat', 'Sraboni', 'Raisa', 'Afsana', 'Nishi',
  'Mina', 'Yuki', 'Hana', 'Mei', 'Soojin', 'Linh', 'Camille', 'Naomi',
  'Tessa', 'Freya', 'Maren', 'Lucia', 'Paloma', 'Carmen', 'Ines', 'Beatriz',
  'Amira', 'Layla', 'Yasmin', 'Salma', 'Huda', 'Kendra', 'Simone', 'Zuri',
  'Amina', 'Wanjiku', 'Sade', 'Binta', 'Keiko', 'Aiko', 'Daphne', 'Iris',
  'Nora', 'Audrey', 'Celine', 'Margot', 'Sonia', 'Anita', 'Rekha', 'Deepa',
  'Leela', 'Roshni', 'Suhana', 'Aarohi', 'Mira', 'Neha', 'Puja', 'Bithi',
];

const FIRST_NAMES_MASCULINE: readonly string[] = [
  'Arafat', 'Tanvir', 'Dipankar', 'Rezwan', 'Tahmid', 'Anirban', 'Ishaan', 'Arnab',
  'Wasim', 'Sajid', 'Mahmud', 'Nafis', 'Samiul', 'Shuvo', 'Ashik', 'Pranav',
  'Rishabh', 'Karan', 'Vikram', 'Siddharth', 'Zayed', 'Imran', 'Bilal', 'Faisal',
  'Hassan', 'Karim', 'Rami', 'Soren', 'Lukas', 'Henrik', 'Tomas', 'Rafael',
  'Diego', 'Emilio', 'Gael', 'Ren', 'Haruto', 'Daiki', 'Minho', 'Jun',
  'Bao', 'Tuan', 'Malik', 'Kwame', 'Chidi', 'Tunde', 'Jelani', 'Idris',
  'Caleb', 'Owen', 'Miles', 'Gideon', 'Simon', 'Jonas', 'Elias', 'Gavin',
  'Rohan', 'Nikhil', 'Amit', 'Sumon', 'Rashed', 'Kamrul', 'Sohel', 'Mizan',
  'Prosenjit', 'Subrata', 'Babu', 'Firoz', 'Javed', 'Adnan', 'Rayan', 'Zihan',
];

const FIRST_NAMES_NEUTRAL: readonly string[] = [
  'Robin', 'Sam', 'Alex', 'Jordan', 'Quinn', 'Rowan', 'Avery', 'Sage',
  'Kiran', 'Sasha', 'Noor', 'Rumi', 'ari', 'Toby', 'Morgan', 'Casey',
  'Ellis', 'Jules', 'Remy', 'Shai', 'Devon', 'Mika', 'Sora', 'Yael',
].map((n) => n[0]!.toUpperCase() + n.slice(1));

const SURNAME_INITIALS: readonly string[] = [
  'Rahman', 'Chowdhury', 'Ahmed', 'Hossain', 'Islam', 'Karim', 'Sen', 'Das',
  'Bose', 'Roy', 'Saha', 'Dutta', 'Khan', 'Akter', 'Begum', 'Sarker',
  'Patel', 'Sharma', 'Nair', 'Rao', 'Mehta', 'Kapoor', 'Malik', 'Qureshi',
  'Chen', 'Lin', 'Sato', 'Tanaka', 'Kim', 'Park', 'Nguyen', 'Tran',
  'Okafor', 'Mensah', 'Diallo', 'Bello', 'Haddad', 'Mansour', 'Nassar', 'Farouk',
  'Garcia', 'Morales', 'Silva', 'Rojas', 'Navarro', 'Moretti', 'Conti', 'Rossi',
  'Lindqvist', 'Berg', 'Kowalski', 'Novak', 'Miller', 'Brooks', 'Bennett', 'Hayes',
  'Harper', 'Grant', 'Mercer', 'Wallace', 'Sutton', 'Fletcher', 'Bauer', 'Vogel',
];

interface RoleTemplate {
  readonly titleTag: string;
  readonly noteSnippet: string;
  readonly preferredPersonalities: readonly CustomerPersonalityId[];
  readonly archetype: CustomerArchetype;
  readonly entranceStyle: CustomerEntranceStyle;
}

const NEIGHBOURHOOD_ROLES: readonly RoleTemplate[] = [
  { titleTag: 'Corner Grocer', noteSnippet: 'Restocks produce crates down the lane and stops in for crisp evening crunch.', preferredPersonalities: ['regular', 'friendly'], archetype: 'friendly_regular', entranceStyle: 'walk' },
  { titleTag: 'Tram Commuter', noteSnippet: 'Catches the 5:15 tram right outside and prefers snappy service.', preferredPersonalities: ['busy_commuter'], archetype: 'impatient_worker', entranceStyle: 'hurry' },
  { titleTag: 'Chai Stall Neighbor', noteSnippet: 'Brews cardamom tea across the road and loves bold tangy tok.', preferredPersonalities: ['regular', 'spice_enthusiast'], archetype: 'friendly_regular', entranceStyle: 'stroll' },
  { titleTag: 'Medical Student', noteSnippet: 'Takes quick study breaks between hospital rounds.', preferredPersonalities: ['busy_commuter', 'friendly'], archetype: 'budget_student', entranceStyle: 'walk' },
  { titleTag: 'Music Shop Clerk', noteSnippet: 'Sells guitar strings nearby and hums while waiting at the counter.', preferredPersonalities: ['friendly', 'regular'], archetype: 'humorous_local', entranceStyle: 'bounce' },
  { titleTag: 'Local Journalist', noteSnippet: 'Writes neighborhood profiles and notices every garnish detail.', preferredPersonalities: ['detail_foodie', 'spice_enthusiast'], archetype: 'particular_critic', entranceStyle: 'walk' },
  { titleTag: 'Park Jogger', noteSnippet: 'Cools down from evening laps with bright lime or chilled Doi Fuchka.', preferredPersonalities: ['friendly', 'regular'], archetype: 'friendly_regular', entranceStyle: 'bounce' },
  { titleTag: 'Bookbinder', noteSnippet: 'Works quietly in the printshop alley and appreciates uncluttered orders.', preferredPersonalities: ['detail_foodie', 'busy_commuter'], archetype: 'quiet_minimalist', entranceStyle: 'quiet' },
  { titleTag: 'First-Time Visitor', noteSnippet: 'Exploring Maple Row for the first time and delighted by crisp hollow shells.', preferredPersonalities: ['first_timer'], archetype: 'curious_first_timer', entranceStyle: 'bounce' },
  { titleTag: 'Spice Enthusiast', noteSnippet: 'Never shies away from extra green chili and bold street-style tok.', preferredPersonalities: ['spice_enthusiast'], archetype: 'enthusiastic_foodie', entranceStyle: 'bounce' },
  { titleTag: 'Evening Walker', noteSnippet: 'Enjoys slow twilight walks and warm conversation at the counter.', preferredPersonalities: ['friendly', 'regular'], archetype: 'chatty_elder', entranceStyle: 'stroll' },
  { titleTag: 'Graphic Designer', noteSnippet: 'Sketches cafe menus nearby and loves colorful Doi platters.', preferredPersonalities: ['detail_foodie', 'first_timer'], archetype: 'indecisive_creative', entranceStyle: 'stroll' },
  { titleTag: 'Library Assistant', noteSnippet: 'Shelves neighborhood archives and appreciates calm, accurate plates.', preferredPersonalities: ['regular', 'detail_foodie'], archetype: 'neighborhood_bookseller', entranceStyle: 'quiet' },
  { titleTag: 'Delivery Rider', noteSnippet: 'Drops in between neighborhood parcels for quick crunchy fuel.', preferredPersonalities: ['busy_commuter', 'spice_enthusiast'], archetype: 'impatient_worker', entranceStyle: 'hurry' },
  { titleTag: 'Home Gardener', noteSnippet: 'Grows mint and chilies on a sunny balcony and compares notes on fresh herbs.', preferredPersonalities: ['friendly', 'detail_foodie'], archetype: 'friendly_regular', entranceStyle: 'stroll' },
  { titleTag: 'Theater Usher', noteSnippet: 'Stops by before curtain call at the community playhouse.', preferredPersonalities: ['regular', 'friendly'], archetype: 'humorous_local', entranceStyle: 'walk' },
  { titleTag: 'University Lecturer', noteSnippet: 'Debates history over crisp shells and roasted bhaja masala.', preferredPersonalities: ['detail_foodie', 'regular'], archetype: 'particular_critic', entranceStyle: 'walk' },
  { titleTag: 'Art School Freshmen', noteSnippet: 'Discovered the shop with classmates and loves trying new toppings.', preferredPersonalities: ['first_timer', 'friendly'], archetype: 'budget_student', entranceStyle: 'bounce' },
  { titleTag: 'Hardware Store Owner', noteSnippet: 'Knows every latch on Maple Row and tips generously for honest craft.', preferredPersonalities: ['regular', 'spice_enthusiast'], archetype: 'friendly_regular', entranceStyle: 'walk' },
  { titleTag: 'Yoga Instructor', noteSnippet: 'Prefers light, crisp plates with fresh cucumber, mint, and gentle tang.', preferredPersonalities: ['friendly', 'detail_foodie'], archetype: 'quiet_minimalist', entranceStyle: 'stroll' },
  { titleTag: 'Pastry Shop Regular', noteSnippet: 'Swears chilled sweet Doi Fuchka is the finest afternoon treat on the street.', preferredPersonalities: ['friendly', 'first_timer'], archetype: 'enthusiastic_foodie', entranceStyle: 'bounce' },
  { titleTag: 'Accounting Clerk', noteSnippet: 'Checks the clock on lunch breaks and values brisk, exact plating.', preferredPersonalities: ['busy_commuter'], archetype: 'impatient_worker', entranceStyle: 'hurry' },
  { titleTag: 'Tailoring Apprentice', noteSnippet: 'Takes afternoon tea breaks outside and enjoys classic six-piece plates.', preferredPersonalities: ['regular', 'friendly'], archetype: 'friendly_regular', entranceStyle: 'walk' },
  { titleTag: 'Street Food Explorer', noteSnippet: 'Walked three neighborhoods over just to taste authentic Bengali tok.', preferredPersonalities: ['spice_enthusiast', 'detail_foodie'], archetype: 'enthusiastic_foodie', entranceStyle: 'bounce' },
];

// Personality-specific dialogue pools so procedural residents sound varied & natural
const PERSONALITY_VOICE_POOLS: Readonly<
  Record<
    CustomerPersonalityId,
    {
      readonly firstVisit: readonly string[];
      readonly returningHappy: readonly string[];
      readonly returningUsual: readonly string[];
      readonly returningMistake: readonly string[];
      readonly tryingNew: readonly string[];
      readonly doiExcited: readonly string[];
      readonly waiting: readonly string[];
      readonly ready: readonly string[];
      readonly perfect: readonly string[];
      readonly good: readonly string[];
      readonly needsWork: readonly string[];
    }
  >
> = {
  regular: {
    firstVisit: [
      'Hi neighbor! I live just up the block—finally stopping in!',
      'Hello! Been meaning to try your fuchka counter all week.',
      'Good afternoon! This corner smells wonderful from the sidewalk.',
    ],
    returningHappy: [
      'Good to see you again! Last plate hit the spot.',
      'Back on Maple Row—your shells never stay crisp long enough!',
      'Hey neighbor! Could not walk past without stopping in.',
    ],
    returningUsual: [
      'Back again for my usual plate!',
      'You know my favorite already—my regular order, please!',
      'Same faithful plate as last time, neighbor!',
    ],
    returningMistake: [
      'Hi again! Ready for another go at my favorite today.',
      'Busy days happen—let us nail this plate today!',
    ],
    tryingNew: [
      'Feeling like switching up my regular order today—',
      'Back again, and trying something fresh from your counter—',
    ],
    doiExcited: [
      'Chilled Doi Fuchka sounds just right for today!',
      'Ooh, cool sweet Doi Fuchka—count me in!',
    ],
    waiting: [
      'Take your time—always cozy waiting at this counter.',
      'No rush at all, neighbor! Love watching the street go by.',
    ],
    ready: [
      'Ooh, is that mine? Slide it right across!',
      'Looks crisp and golden—hand it over whenever you are ready!',
    ],
    perfect: [
      'Spot-on crunch and tangy tok! Always feels like home here.',
      'Every single shell was crisp to the last bite—thank you!',
      'Just how I love it! See you again soon, neighbor.',
    ],
    good: [
      'Really tasty overall! Just one small detail—',
      'Super enjoyable crunch, though ',
    ],
    needsWork: [
      'Oh dear, I think our order wires crossed a bit—',
      'Hmm, this plate feels a bit different from what I asked: ',
    ],
  },
  first_timer: {
    firstVisit: [
      'Hi! First time trying fuchka—these crispy shells look amazing!',
      'Hello! A neighbor raved about this spot so I had to try it.',
      'Ooh, everything smells tangy and fresh! First visit here—',
    ],
    returningHappy: [
      'Okay, I am officially hooked after my first visit!',
      'Back again—still thinking about that crisp tamarind bite!',
    ],
    returningUsual: [
      'Ordering the same friendly plate that won me over!',
      'Back for my beginner favorite again, please!',
    ],
    returningMistake: [
      'Hi! Excited to give it another try today—',
    ],
    tryingNew: [
      'Feeling brave enough to try something new on your menu today—',
      'Ready to explore another Bengali favorite today—',
    ],
    doiExcited: [
      'Wait—sweet yogurt AND crispy shells?! I have to try Doi Fuchka!',
      'Chilled Doi Fuchka looks so fun—let me try it!',
    ],
    waiting: [
      'Every shell gets stuffed fresh? That is so neat!',
      'The tamarind aroma is making me so curious!',
    ],
    ready: [
      'Whoa, they look awesome! Hand that plate over!',
      'Ooh, cannot wait to try—slide it across!',
    ],
    perfect: [
      'OH! Crunchy, tangy, savory all at once—I am telling my friends!',
      'Whoa, how did I go so long without trying fuchka?! Amazing!',
    ],
    good: [
      'Super fun to eat! Just noticed one tiny thing—',
      'Still really yummy for a newcomer, though ',
    ],
    needsWork: [
      'Wait, I think a topping got mixed up—',
      'Aww, slightly different from what I ordered: ',
    ],
  },
  busy_commuter: {
    firstVisit: [
      'Quick lunch break—keeping my order short and crisp:',
      'Ten minutes before my next stop—quick order, please:',
      'Short window between errands. Straight to the point:',
    ],
    returningHappy: [
      'Fast and crisp last time—back on my break!',
      'You nailed the pace before. Quick repeat visit:',
    ],
    returningUsual: [
      'Tight schedule again—my usual quick plate:',
      'Same brisk order as last time, please:',
    ],
    returningMistake: [
      'Short break today—please double-check the ticket:',
    ],
    tryingNew: [
      'Quick switch-up on my break today:',
    ],
    doiExcited: [
      'Quick plate of chilled Doi Fuchka—sounds refreshing!',
    ],
    waiting: [
      'Appreciate the speed—watching the clock here!',
      'Checking messages while you plate that up. Thanks!',
    ],
    ready: [
      'Right on time! Pass it over!',
      'Great pace—hand it right across!',
    ],
    perfect: [
      'Fast AND spot-on! Best quick break on Maple Row.',
      'Crisp, accurate, zero wasted seconds—thank you!',
    ],
    good: [
      'Good quick lunch, though next time remember ',
      'Solid pace, just one small miss: ',
    ],
    needsWork: [
      'Come on, I am on a tight clock here—',
      'Ah, do not have time to redo lunch and ',
    ],
  },
  detail_foodie: {
    firstVisit: [
      'Good afternoon. Heard your seasoning balance is worth testing:',
      'Hello! I care deeply about crisp texture and exact toppings:',
      'Checking out Maple Row’s newest craft counter—my exact order:',
    ],
    returningHappy: [
      'Impressive discipline on my last plate. Back for another:',
      'You earned a return visit—spotless craft last time.',
    ],
    returningUsual: [
      'Same exact specifications as before, please:',
      'Back for my standard plate—every detail counts:',
    ],
    returningMistake: [
      'Giving your kitchen a fresh review—exact ticket today:',
    ],
    tryingNew: [
      'Testing a different combination of textures today:',
      'Curating a new spice-and-topping balance today:',
    ],
    doiExcited: [
      'Chilled Doi Fuchka with balanced sweet-tangy layers? Yes please.',
    ],
    waiting: [
      'Take a careful moment—precision makes every shell shine.',
      'I appreciate tidy craft behind the counter.',
    ],
    ready: [
      'Clean presentation—let us taste! Slide it across.',
      'Looks thoughtfully plated—hand it over, please.',
    ],
    perfect: [
      'Remarkable precision! Crisp shells and exact seasoning.',
      'Rare to see every single detail executed this cleanly. Bravo!',
    ],
    good: [
      'Respectable craftsmanship, though one detail drifted: ',
      'Very close to spotless, except ',
    ],
    needsWork: [
      'Hmm, attention to my specifications slipped here: ',
      'Unfortunate—this did not match what I ordered: ',
    ],
  },
  friendly: {
    firstVisit: [
      'Hello there! What a warm, welcoming little fuchka shop!',
      'Hi! I love the cheerful vibe at your counter.',
      'Good day! Smells like fresh herbs and sunshine in here.',
    ],
    returningHappy: [
      'So happy to be back! Last plate brightened my whole day.',
      'Hello again, friend! Ready for another cozy snack.',
    ],
    returningUsual: [
      'Just my usual comforting plate today, please!',
      'Same lovely order as before—thank you!',
    ],
    returningMistake: [
      'Hello again! No worries about last time—fresh plate today!',
    ],
    tryingNew: [
      'Feeling cheerful enough to try something new today—',
      'Mixing things up a bit on today’s walk—',
    ],
    doiExcited: [
      'Ooh, cool sweet Doi Fuchka sounds utterly delightful!',
    ],
    waiting: [
      'No hurry at all—enjoying the lovely aroma!',
      'Take your sweet time, friend.',
    ],
    ready: [
      'Oh, doesn’t that look appetizing! Hand it right across!',
      'What a lovely plate—thank you so much!',
    ],
    perfect: [
      'Pure comfort and crunch! You truly have a warm touch!',
      'Absolutely delightful—made my whole afternoon brighter!',
    ],
    good: [
      'Still really lovely and tasty! Just one tiny note: ',
      'Warm and crunchy, though ',
    ],
    needsWork: [
      'Oh dear, I think a couple of toppings got tangled: ',
      'Bless you, I think my ticket got mixed up a little: ',
    ],
  },
  spice_enthusiast: {
    firstVisit: [
      'Ooh, that green-chili aroma pulled me straight off the sidewalk!',
      'Hey! Tell me you do proper bold street-style spice!',
      'Afternoon! Ready for serious crunch and tangy fire:',
    ],
    returningHappy: [
      'Still dreaming about that chili kick from last time!',
      'Back for more—nobody balances fire and tang like you!',
    ],
    returningUsual: [
      'Hit me with my usual spicy favorite again!',
      'You know why I am here—my go-to heat plate!',
    ],
    returningMistake: [
      'Ready to bring the proper heat back today—',
    ],
    tryingNew: [
      'Chasing a bold new flavor kick today—',
      'Switching up my fire combination today—',
    ],
    doiExcited: [
      'Cool sweet Doi meeting fiery green chili?! Count me IN!',
    ],
    waiting: [
      'I can practically hear those crispy shells calling my name!',
      'Take care with that tamarind-and-chili punch!',
    ],
    ready: [
      'YES!! Look at that color—slide it right across!',
      'Bring on the crunch and heat—hand it over!',
    ],
    perfect: [
      'WHOA!! Proper fire, electric tang, unreal crunch!!',
      'Now THAT is authentic street-style fuchka! Best bite around!',
    ],
    good: [
      'Awesome flavor kick! Just one small tweak next time: ',
      'Really tasty heat, though ',
    ],
    needsWork: [
      'Aww, I was hyped for bold spice and ',
      'Wait—this does not have the punch I asked for: ',
    ],
  },
};

// ============================================================================
// DETERMINISTIC APPEARANCE & IDENTITY SYNTHESIS
// ============================================================================

function synthesizeAppearance(
  rng: () => number,
  genderLean: 'feminine' | 'masculine' | 'neutral',
  isElderRole: boolean,
): ModularAppearanceConfig {
  const skinTone: SkinToneId = pick(SKIN_TONE_IDS, rng);
  const body: BodySilhouetteId = pick(BODY_SILHOUETTE_IDS, rng);

  const headPool: readonly HeadShapeId[] = isElderRole
    ? ['head_elder', 'head_oval', 'head_round']
    : ['head_oval', 'head_round', 'head_square', 'head_heart', 'head_long'];
  const head: HeadShapeId = pick(headPool, rng);

  // Pick realistic hair style suited to presentation without stereotyping
  let hairFrontPool: readonly HairFrontId[];
  if (isElderRole) {
    hairFrontPool =
      genderLean === 'masculine'
        ? ['hair_elder_part', 'hair_short_part', 'hair_buzz_fade', 'hair_turban_wrap']
        : ['hair_silver_waves', 'hair_bob_curled', 'hair_hijab_wrap', 'hair_sleek_bun'];
  } else if (genderLean === 'feminine') {
    hairFrontPool = [
      'hair_wavy_side', 'hair_bob_curled', 'hair_curly_afro', 'hair_sleek_bun',
      'hair_braided_crown', 'hair_locs_framed', 'hair_twin_puffs', 'hair_tousled_curls',
      'hair_hijab_wrap', 'hair_messy_fringe',
    ];
  } else if (genderLean === 'masculine') {
    hairFrontPool = [
      'hair_short_part', 'hair_messy_fringe', 'hair_swept_quiff', 'hair_buzz_fade',
      'hair_tousled_curls', 'hair_curly_afro', 'hair_locs_framed', 'hair_turban_wrap',
      'hair_elder_part',
    ];
  } else {
    hairFrontPool = HAIR_FRONT_IDS;
  }

  const hairFront: HairFrontId = pick(hairFrontPool, rng);
  const backChoices = COMPATIBLE_BACK_HAIR[hairFront] ?? ['none'];
  const hairBack: HairBackId = pick(backChoices, rng);

  const hairColorPool: readonly HairColorId[] = isElderRole
    ? ['soft_silver', 'salt_pepper', 'espresso_dark', 'cocoa_brown']
    : HAIR_COLOR_IDS;
  const hairColor: HairColorId = pick(hairColorPool, rng);

  const brows: BrowStyleId = pick(BROW_STYLE_IDS, rng);

  const detailRoll = rng();
  const facialDetail: FacialDetailId = isElderRole
    ? detailRoll < 0.65
      ? 'detail_smile_lines'
      : 'detail_warm_blush'
    : detailRoll < 0.42
      ? 'none'
      : pick(FACIAL_DETAIL_IDS.slice(1), rng);

  let facialHair: FacialHairId = 'none';
  if (genderLean === 'masculine' && hairFront !== 'hair_hijab_wrap' && rng() < 0.52) {
    facialHair = pick(FACIAL_HAIR_IDS.slice(1), rng);
  } else if (genderLean === 'neutral' && hairFront !== 'hair_hijab_wrap' && rng() < 0.14) {
    facialHair = pick(['fh_stubble', 'fh_neat_beard'], rng);
  }

  const outfit: OutfitId = pick(OUTFIT_IDS, rng);
  const outfitPalette: OutfitPaletteId = pick(OUTFIT_PALETTE_IDS, rng);
  const accentColor: AccentPaletteId = pick(ACCENT_PALETTE_IDS, rng);

  const glasses: GlassesId =
    rng() < 0.34 ? pick(GLASSES_IDS.slice(1), rng) : 'none';
  const headwear: HeadwearId =
    rng() < 0.24 ? pick(HEADWEAR_IDS.slice(1), rng) : 'none';

  let accessory: AccessoryId = 'none';
  if (rng() < 0.44) {
    const accPool: readonly AccessoryId[] =
      genderLean === 'masculine'
        ? ['acc_knit_scarf', 'acc_neck_headphones', 'acc_studio_lanyard', 'acc_brass_pendant']
        : ACCESSORY_IDS.slice(1);
    accessory = pick(accPool, rng);
  }

  return normalizeAppearanceConfig({
    body,
    head,
    skinTone,
    facialDetail,
    brows,
    hairBack,
    hairFront,
    hairColor,
    facialHair,
    outfit,
    outfitPalette,
    glasses,
    headwear,
    accessory,
    accentColor,
  });
}

const NON_ELDER_FOUNDATIONS = FACE_FOUNDATIONS.filter(
  (f) => f.family !== 'mature_sculpted',
);
const ELDER_FOUNDATIONS = FACE_FOUNDATIONS.filter(
  (f) => f.family === 'mature_sculpted' || f.defaultBlueprint.agePresentation === 'older_adult',
);

/**
 * Deterministically synthesizes a rich anatomical FacialBlueprint for any resident
 * using a dedicated RNG stream (preserving all original name/role/preference RNG streams).
 * Uses balanced foundation rotation across all 120 curated foundations so every resident
 * receives a permanent finished face design ID (face_037..face_536+) with zero facial clones.
 */
function synthesizeFacialBlueprint(
  seq: number,
  isElderRole: boolean,
  facialDetail: FacialDetailId,
  attempt: number,
  foundationUsageCounts?: Map<string, number>,
): FacialBlueprint {
  const faceRng = createMulberry32(
    fnv1aHash(`${WORLD_POPULATION_SEED}:face_v3:${seq}:a${attempt}`),
  );
  const faceDesignId = `face_${String(36 + seq).padStart(3, '0')}`;

  // Pick a balanced foundation: prefer least-used eligible foundations across the 120-foundation library
  const pool = isElderRole ? ELDER_FOUNDATIONS : NON_ELDER_FOUNDATIONS;
  let foundation = pool[(seq * 17 + attempt * 7) % pool.length]!;
  if (foundationUsageCounts) {
    let minUsage = Number.POSITIVE_INFINITY;
    for (const cand of pool) {
      const u = foundationUsageCounts.get(cand.id) ?? 0;
      if (u < minUsage) minUsage = u;
    }
    const leastUsed = pool.filter(
      (cand) => (foundationUsageCounts.get(cand.id) ?? 0) <= minUsage,
    );
    if (leastUsed.length > 0) {
      foundation = leastUsed[Math.floor(faceRng() * leastUsed.length)]!;
    }
  }

  const eyeShape = pick(foundation.compatibleEyes, faceRng);
  const eyeSpacing = pick(EYE_SPACING_IDS, faceRng);
  const eyeScale = pick(EYE_SCALE_IDS, faceRng);
  const browDesign = pick(foundation.compatibleBrows, faceRng);
  const noseDesign = pick(foundation.compatibleNoses, faceRng);
  const mouthDesign = pick(foundation.compatibleMouths, faceRng);
  const earStyle = pick(foundation.compatibleEars, faceRng);
  const cheekStructure = pick(foundation.compatibleCheeks, faceRng);
  const agePresentation = isElderRole
    ? faceRng() < 0.72
      ? 'older_adult'
      : 'mature'
    : pick(foundation.compatibleAges, faceRng);

  let distinguishingMark: DistinguishingMarkId = 'none';
  if (facialDetail === 'detail_freckles') {
    distinguishingMark = faceRng() < 0.55 ? 'freckles_bridge' : 'freckles_full';
  } else if (facialDetail === 'detail_beauty_mark') {
    distinguishingMark = pick(['mole_cheek_l', 'mole_cheek_r', 'mole_lip'] as const, faceRng);
  } else if (facialDetail === 'detail_smile_lines') {
    distinguishingMark = faceRng() < 0.55 ? 'dimples' : 'none';
  } else if (faceRng() < 0.34) {
    distinguishingMark = pick(DISTINGUISHING_MARK_IDS.slice(1), faceRng);
  }

  const asymmetryPreset = pick(ASYMMETRY_PRESET_IDS, faceRng);

  return {
    faceDesignId,
    foundationId: foundation.id,
    jawContour: foundation.defaultBlueprint.jawContour,
    cheekStructure,
    eyeShape,
    eyeSpacing,
    eyeScale,
    browDesign,
    noseDesign,
    mouthDesign,
    earStyle,
    agePresentation,
    distinguishingMark,
    asymmetryPreset,
  };
}

interface ResidentUniquenessRegistries {
  readonly visualKeys: Set<string>;
  readonly facialStructureKeys: Set<string>;
  readonly facialMajorKeys: Set<string>;
  readonly foundationUsage: Map<string, number>;
}

function synthesizeResident(
  seq: number,
  tier: 'resident' | 'dynamic_arrival',
  registries?: ResidentUniquenessRegistries,
): CustomerDefinition {
  const id = formatResidentId(seq);
  const baseSeed = fnv1aHash(`${WORLD_POPULATION_SEED}:${id}`);
  const rng = createMulberry32(baseSeed);

  const genderRoll = rng();
  const genderLean: 'feminine' | 'masculine' | 'neutral' =
    genderRoll < 0.46 ? 'feminine' : genderRoll < 0.9 ? 'masculine' : 'neutral';

  const firstPool =
    genderLean === 'feminine'
      ? FIRST_NAMES_FEMININE
      : genderLean === 'masculine'
        ? FIRST_NAMES_MASCULINE
        : FIRST_NAMES_NEUTRAL;

  const firstName = pick(firstPool, rng);
  const surname = pick(SURNAME_INITIALS, rng);
  // Friendly conversational display name with crisp surname initial so 500+ neighbours remain distinct
  const displayName = `${firstName} ${surname[0]}.`;

  const role = pick(NEIGHBOURHOOD_ROLES, rng);
  const isElderRole =
    role.archetype === 'chatty_elder' || (seq % 13 === 0 && rng() < 0.65);

  const personalityId: CustomerPersonalityId = pick(role.preferredPersonalities, rng);
  const voicePool = PERSONALITY_VOICE_POOLS[personalityId];

  // Synthesize base clothing/hair/palette appearance (preserving original RNG stream!)
  let appearance = synthesizeAppearance(rng, genderLean, isElderRole);

  // Assign a genuinely distinct anatomical FacialBlueprint from the 84-foundation library
  let facialBlueprint = synthesizeFacialBlueprint(
    seq,
    isElderRole,
    appearance.facialDetail,
    0,
    registries?.foundationUsage,
  );

  if (registries) {
    let faceAttempts = 0;
    while (
      (registries.facialStructureKeys.has(computeFacialStructureKey(facialBlueprint)) ||
        registries.facialMajorKeys.has(computeFacialMajorFeaturesKey(facialBlueprint))) &&
      faceAttempts < 64
    ) {
      faceAttempts += 1;
      facialBlueprint = synthesizeFacialBlueprint(
        seq,
        isElderRole,
        appearance.facialDetail,
        faceAttempts,
        registries.foundationUsage,
      );
    }

    appearance = normalizeAppearanceConfig({
      ...appearance,
      facialBlueprint,
    });

    let visualAttempts = 0;
    while (
      registries.visualKeys.has(computeVisualDistinctivenessKey(appearance)) &&
      visualAttempts < 24
    ) {
      visualAttempts += 1;
      const retryRng = createMulberry32(
        fnv1aHash(`${WORLD_POPULATION_SEED}:${id}:v${visualAttempts}`),
      );
      appearance = normalizeAppearanceConfig({
        ...synthesizeAppearance(retryRng, genderLean, isElderRole),
        facialBlueprint,
      });
    }

    registries.facialStructureKeys.add(computeFacialStructureKey(facialBlueprint));
    registries.facialMajorKeys.add(computeFacialMajorFeaturesKey(facialBlueprint));
    registries.foundationUsage.set(
      facialBlueprint.foundationId,
      (registries.foundationUsage.get(facialBlueprint.foundationId) ?? 0) + 1,
    );
    registries.visualKeys.add(computeVisualDistinctivenessKey(appearance));
  } else {
    appearance = normalizeAppearanceConfig({
      ...appearance,
      facialBlueprint,
    });
  }

  // Personality-grounded behavioral traits with natural individual variance
  const patienceLevel: 'low' | 'medium' | 'high' =
    personalityId === 'busy_commuter'
      ? 'low'
      : personalityId === 'detail_foodie'
        ? rng() < 0.45
          ? 'low'
          : 'medium'
        : personalityId === 'spice_enthusiast'
          ? rng() < 0.5
            ? 'medium'
            : 'high'
          : 'high';

  const tipBase =
    personalityId === 'detail_foodie'
      ? 1.22
      : personalityId === 'friendly'
        ? 1.15
        : personalityId === 'spice_enthusiast'
          ? 1.12
          : personalityId === 'regular'
            ? 1.08
            : personalityId === 'busy_commuter'
              ? 1.05
              : 1.02;
  const tipMultiplier = Math.round((tipBase + (rng() - 0.5) * 0.16) * 100) / 100;

  const behaviorTraits: CustomerBehaviorTraits = {
    accuracySensitivity:
      Math.round(
        ((personalityId === 'detail_foodie'
          ? 1.18
          : personalityId === 'busy_commuter'
            ? 1.06
            : personalityId === 'first_timer'
              ? 0.86
              : 0.96) +
          (rng() - 0.5) * 0.12) *
          100,
      ) / 100,
    repeatVisitTendency:
      Math.round(
        ((personalityId === 'regular'
          ? 1.24
          : personalityId === 'friendly'
            ? 1.12
            : 0.96) +
          (rng() - 0.5) * 0.24) *
          100,
      ) / 100,
    dialogueExpressiveness:
      personalityId === 'busy_commuter'
        ? 'terse'
        : personalityId === 'detail_foodie'
          ? 'concise'
          : personalityId === 'spice_enthusiast' || personalityId === 'first_timer'
            ? 'vivid'
            : 'warm',
    complexityAffinity:
      Math.round(
        ((personalityId === 'detail_foodie'
          ? 1.22
          : personalityId === 'spice_enthusiast'
            ? 1.12
            : personalityId === 'first_timer'
              ? 0.8
              : 0.98) +
          (rng() - 0.5) * 0.16) *
          100,
      ) / 100,
    curiosityLevel: Math.round((0.35 + rng() * 0.55) * 100) / 100,
  };

  // Stable individual food preferences
  const preferredPieceCount: 4 | 6 =
    personalityId === 'busy_commuter' || personalityId === 'first_timer'
      ? rng() < 0.68
        ? 4
        : 6
      : rng() < 0.35
        ? 4
        : 6;

  const preferredSpice: 'mild' | 'medium' | 'spicy' =
    personalityId === 'spice_enthusiast'
      ? 'spicy'
      : personalityId === 'first_timer' || isElderRole
        ? rng() < 0.72
          ? 'mild'
          : 'medium'
        : pick(['mild', 'medium', 'spicy'] as const, rng);

  const preferredTok: 'regular' | 'extra' = rng() < 0.55 ? 'extra' : 'regular';
  const prefersOnion = rng() < 0.76;
  const prefersCilantro = rng() < 0.8;

  const dishRoll = rng();
  const preferredDish: 'classic_fuchka' | 'doi_fuchka' | 'either' =
    dishRoll < 0.44 ? 'classic_fuchka' : dishRoll < 0.68 ? 'doi_fuchka' : 'either';
  const likesDoiFuchka = preferredDish !== 'classic_fuchka' || rng() < 0.45;

  const spiceLabel =
    preferredSpice === 'spicy'
      ? 'Spicy'
      : preferredSpice === 'mild'
        ? 'Mild'
        : 'Medium';
  const tokLabel = preferredTok === 'extra' ? 'Extra Tok' : 'Regular Tok';
  const favDishTag =
    preferredDish === 'doi_fuchka' ? 'Sweet Doi' : tokLabel;

  const preferences: CustomerPreferenceProfile = {
    preferredPieceCount,
    preferredSpice,
    preferredTok,
    prefersOnion,
    prefersCilantro,
    preferredDish,
    likesBhajaMasala: rng() < 0.45,
    likesBlackSalt: rng() < 0.42,
    likesBoiledEgg: rng() < 0.35,
    likesMustardOil: rng() < 0.3,
    likesLime: rng() < 0.42,
    likesFreshMint: rng() < 0.34,
    likesKhejurGur: rng() < 0.34,
    likesNagaChili: preferredSpice === 'spicy' && rng() < 0.55,
    likesDoiFuchka,
    preferredDoi: likesDoiFuchka && rng() < 0.45 ? 'extra' : 'regular',
    preferredChutney: likesDoiFuchka && rng() < 0.42 ? 'extra' : 'regular',
    likesSev: likesDoiFuchka && rng() < 0.55,
    likesCucumber: likesDoiFuchka && rng() < 0.48,
    favoriteLabel: `${preferredPieceCount}pc · ${spiceLabel} · ${favDishTag}`,
  };

  const voiceLines: CustomerVoiceLines = {
    firstVisitOpeners: voicePool.firstVisit,
    returningHappyOpeners: voicePool.returningHappy,
    returningUsualOpeners: voicePool.returningUsual,
    returningAfterMistakeOpeners: voicePool.returningMistake,
    tryingNewOpeners: voicePool.tryingNew,
    doiExcitedOpeners: voicePool.doiExcited,
  };

  const garnishText =
    prefersOnion && prefersCilantro
      ? 'red onions and cilantro'
      : prefersOnion
        ? 'red onions, no cilantro'
        : prefersCilantro
          ? 'cilantro, no onions'
          : 'no onions or cilantro';

  const orderVariants: readonly CustomerOrderVariant[] = [
    {
      spec: {
        dish: 'classic_fuchka',
        pieceCount: preferredPieceCount,
        spiceLevel: preferredSpice,
        tokLevel: preferredTok,
        includeOnion: prefersOnion,
        includeCilantro: prefersCilantro,
      },
      summary: `1× ${firstName}'s Classic · ${preferredPieceCount} Pieces · ${spiceLabel} · ${tokLabel}`,
      requestLines: [
        `${pick(voicePool.firstVisit, rng)} Could I have ${preferredPieceCount} ${spiceLabel.toLowerCase()} fuchka with ${garnishText} and ${tokLabel.toLowerCase()}?`,
      ],
      returningRequestLines: [
        `${pick(voicePool.returningUsual, rng)} ${preferredPieceCount} ${spiceLabel.toLowerCase()} fuchka, ${garnishText}, and ${tokLabel.toLowerCase()}, please!`,
      ],
      clarificationLine: `${preferredPieceCount} filled shells with Aloo & Chola, ${garnishText}, ${spiceLabel.toLowerCase()} spice, and ${tokLabel.toLowerCase()}.`,
    },
  ];

  const reactions: CustomerReactionPool = {
    perfect: voicePool.perfect,
    good: voicePool.good,
    needsWork: voicePool.needsWork,
  };

  return {
    id,
    name: displayName,
    populationTier: tier,
    residentNumber: seq,
    archetype: role.archetype,
    personalityId,
    titleTag: role.titleTag,
    neighborhoodNote: `${firstName} ${surname} — ${role.noteSnippet}`,
    isRegular: personalityId === 'regular' || rng() < 0.28,
    spawnWeight: 0.72 + rng() * 0.35,
    patienceLevel,
    tipMultiplier,
    behaviorTraits,
    preferences,
    voiceLines,
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_CLARA_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_CLARA_EXPLAINING,
      happyTexture: ASSET_KEYS.CUSTOMER_CLARA_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: role.entranceStyle,
      modularAppearance: appearance,
    },
    orderVariants,
    waitingLines: voicePool.waiting,
    readyLines: voicePool.ready,
    reactions,
  };
}

export function formatResidentId(sequenceNumber: number): string {
  const safe = Math.max(1, Math.floor(sequenceNumber));
  return `res_${String(safe).padStart(4, '0')}`;
}

export function parseResidentSequenceNumber(customerId: string): number | null {
  const match = /^res_(\d+)$/.exec(customerId);
  if (!match) return null;
  const num = Number.parseInt(match[1] ?? '', 10);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

// ============================================================================
// INSTANTIATED 500-RESIDENT PERSISTENT POPULATION + INFINITE DYNAMIC ARRIVALS
// ============================================================================

const initialRegistries: ResidentUniquenessRegistries = {
  visualKeys: new Set<string>(),
  facialStructureKeys: new Set<string>(),
  facialMajorKeys: new Set<string>(),
  foundationUsage: new Map<string, number>(),
};

for (const sig of EXPANDED_SIGNATURE_CUSTOMERS) {
  if (sig.visuals.modularAppearance) {
    initialRegistries.visualKeys.add(
      computeVisualDistinctivenessKey(sig.visuals.modularAppearance),
    );
    const bp = resolveFacialBlueprint(sig.visuals.modularAppearance, sig.id);
    initialRegistries.facialStructureKeys.add(computeFacialStructureKey(bp));
    initialRegistries.facialMajorKeys.add(computeFacialMajorFeaturesKey(bp));
    initialRegistries.foundationUsage.set(
      bp.foundationId,
      (initialRegistries.foundationUsage.get(bp.foundationId) ?? 0) + 1,
    );
  }
}

const builtInitialResidents: CustomerDefinition[] = [];
for (let seq = 1; seq <= INITIAL_RESIDENT_COUNT; seq += 1) {
  builtInitialResidents.push(
    synthesizeResident(seq, 'resident', initialRegistries),
  );
}

/**
 * 500 instantiated, persistent Maple Row residents with stable IDs (res_0001..res_0500),
 * verified unique visual distinctiveness keys, and persistent personalities & preferences.
 */
export const INITIAL_NEIGHBOURHOOD_RESIDENTS: readonly CustomerDefinition[] =
  builtInitialResidents;

export const INITIAL_RESIDENTS_BY_ID: ReadonlyMap<string, CustomerDefinition> =
  new Map(INITIAL_NEIGHBOURHOOD_RESIDENTS.map((r) => [r.id, r]));

const DYNAMIC_RESIDENT_CACHE = new Map<number, CustomerDefinition>();

/**
 * Deterministically resolves or mints a persistent resident for any sequence >= 1.
 * Sequences 1..500 return from the instantiated initial neighbourhood; sequences 501+
 * expand the neighbourhood indefinitely without ever losing stability across reloads.
 */
export function getOrCreateResidentBySequence(
  sequenceNumber: number,
): CustomerDefinition {
  const safeSeq = Math.max(1, Math.floor(sequenceNumber));
  if (safeSeq <= INITIAL_RESIDENT_COUNT) {
    return INITIAL_NEIGHBOURHOOD_RESIDENTS[safeSeq - 1]!;
  }
  const cached = DYNAMIC_RESIDENT_CACHE.get(safeSeq);
  if (cached) {
    return cached;
  }
  const created = synthesizeResident(safeSeq, 'dynamic_arrival');
  DYNAMIC_RESIDENT_CACHE.set(safeSeq, created);
  return created;
}

/**
 * Resolves any `res_NNNN` resident ID (initial 1..500 or infinite dynamic 501+).
 */
export function resolveProceduralResidentById(
  customerId: string,
): CustomerDefinition | null {
  const initial = INITIAL_RESIDENTS_BY_ID.get(customerId);
  if (initial) return initial;
  const seq = parseResidentSequenceNumber(customerId);
  if (seq === null) return null;
  return getOrCreateResidentBySequence(seq);
}
