import { ASSET_KEYS } from '../assets/assetManifest';
import type { CustomerDefinition } from './customerTypes';

/**
 * Cast of 12 original illustrated customers reflecting a lively multicultural
 * neighborhood around our modern Bengali fuchka shop.
 */
export const CUSTOMER_ROSTER: readonly CustomerDefinition[] = [
  {
    id: 'clara',
    name: 'Clara',
    archetype: 'friendly_regular',
    personalityId: 'regular',
    titleTag: 'Neighborhood Regular',
    isRegular: true,
    spawnWeight: 1.35,
    patienceLevel: 'high',
    tipMultiplier: 1.0,
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'medium',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      likesBhajaMasala: true,
      likesBoiledEgg: true,
      likesLime: true,
      likesDoiFuchka: true,
      likesSev: true,
      favoriteLabel: '6pc · Medium · Extra Tok',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_CLARA_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_CLARA_EXPLAINING,
      happyTexture: ASSET_KEYS.CUSTOMER_CLARA_HAPPY,
      originX: 0.37,
      baseScale: 0.78,
      entranceStyle: 'walk',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Classic Crispy Fuchka · 6 Pieces · Medium Spice · Extra Tok',
        requestLines: [
          "Hi! I've been craving your fuchka all week—can I get a classic plate with extra tangy tamarind tok?",
          'Good to see you! Could I have six classic medium-spice fuchka with extra tangy tok, please?',
        ],
        returningRequestLines: [
          "Back again! You already know my weak spot—six classic medium fuchka with extra tangy tok!",
          "I couldn't walk past without stopping in! My usual six classic fuchka with extra tok, please.",
        ],
        clarificationLine:
          'Six crispy shells with Aloo & Chola, red onions, cilantro, medium (1×) green chili, and extra (2×) tamarind tok!',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'regular',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Classic Fuchka · 6 Pieces · Medium Spice · Regular Tok',
        requestLines: [
          'Hello! Just a classic six-piece fuchka with medium spice and regular tamarind tok today, please!',
        ],
        returningRequestLines: [
          'Keeping it classic today—six pieces, medium chili, onions, cilantro, and regular tok!',
        ],
        clarificationLine:
          'Six crispy shells stuffed with Aloo & Chola, red onions, cilantro, medium (1×) green chili, and regular (1×) tok.',
      },
    ],
    waitingLines: [
      'Awesome, thank you so much! Take your time—it always smells amazing in here.',
      'No rush at all! I love watching the street from this counter.',
    ],
    readyLines: [
      'Ooh, is that plate for me? Hand it right over!',
      'That looks so crisp! Slide it across whenever you are ready.',
    ],
    reactions: {
      perfect: [
        'These are AMAZING! That tamarind tok is pure magic!',
        'Every single shell has the best crunch—thank you so much!',
        'Spot-on spice and tangy tok! You never miss.',
      ],
      good: [
        'Mmm, still super tasty! Just one tiny thing—',
        'So close to my favorite! Just noticed ',
      ],
      needsWork: [
        "Oh dear, I think our wires crossed a bit—",
        "Hmm, this plate feels a little off from what I ordered—",
      ],
    },
  },
  {
    id: 'nabil',
    name: 'Nabil',
    archetype: 'quirky_podcaster',
    personalityId: 'spice_enthusiast',
    titleTag: 'Host of "The Crunch Report"',
    isRegular: true,
    spawnWeight: 1.25,
    patienceLevel: 'high',
    tipMultiplier: 1.15,
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'spicy',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      likesBhajaMasala: true,
      likesBlackSalt: true,
      likesMustardOil: true,
      likesNagaChili: true,
      favoriteLabel: '6pc · Spicy · Extra Tok',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_NABIL_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_NABIL_EXPLAINING,
      happyTexture: ASSET_KEYS.CUSTOMER_NABIL_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'bounce',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'spicy',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Investigative Fuchka · 6 Pieces · Spicy · Extra Tok',
        requestLines: [
          "*whispers* Don't look now—I'm recording Episode 14 of The Crunch Report. Six spicy fuchka, full garnish, extra tok!",
          'Psst! My listeners need acoustic proof of peak crispiness. Six spicy shells, onions, cilantro, extra tangy tok!',
        ],
        returningRequestLines: [
          'Update: we gained THREE new subscribers! Give me six spicy fuchka with extra tok for a follow-up crunch audit!',
          '*clicks recorder* Nabil here, live at my favorite counter. Six spicy fuchka, full toppings, extra tok!',
        ],
        clarificationLine:
          'For the record: six shells, Aloo & Chola, red onions, cilantro, double (2×) green chili, and extra (2×) tamarind tok!',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Acoustic Classic · 6 Pieces · Medium Spice · Extra Tok',
        requestLines: [
          'Quietly testing a theory about tamarind acidity today. Six medium-spice fuchka with full toppings and extra tok!',
        ],
        returningRequestLines: [
          'The Crunch Report returns! Six medium fuchka, onions, cilantro, extra tok—mind if I record the first bite?',
        ],
        clarificationLine:
          'Six crispy shells, Aloo & Chola, red onions, cilantro, medium (1×) chili, and extra (2×) tok. Strictly scientific.',
      },
    ],
    waitingLines: [
      '*taps microphone* Testing, testing... potato masala ambience sounds promising!',
      'Take your time—true investigative journalism cannot be rushed.',
    ],
    readyLines: [
      'Levels are set! Slide the evidence across the counter!',
      'Ooh, listen to that structural integrity—hand it right over!',
    ],
    reactions: {
      perfect: [
        'UNBELIEVABLE CRUNCH! Did the mic catch that?! Five stars on The Crunch Report!',
        'Wait... that tamarind balance is suspiciously good. My listeners are going to lose it!',
        'Acoustic perfection! Crisp shell, bright tok—case officially closed!',
      ],
      good: [
        'Hmm, intriguing crunch acoustics, though for my show notes—',
        'Solid texture, almost a breakthrough! Just one anomaly: ',
      ],
      needsWork: [
        'HOLD EVERYTHING—something about this crunch sounds suspicious! ',
        'Wait a minute... the evidence does not match my order: ',
      ],
    },
  },
  {
    id: 'marcus',
    name: 'Marcus',
    archetype: 'impatient_worker',
    personalityId: 'busy_commuter',
    titleTag: 'Lunch-Break Analyst',
    isRegular: false,
    spawnWeight: 1.0,
    patienceLevel: 'low',
    tipMultiplier: 1.05,
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'spicy',
      preferredTok: 'regular',
      prefersOnion: false,
      prefersCilantro: true,
      likesBlackSalt: true,
      likesMustardOil: true,
      likesLime: true,
      favoriteLabel: '4pc · Spicy · No Onions',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_MARCUS_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_MARCUS_NEUTRAL,
      happyTexture: ASSET_KEYS.CUSTOMER_MARCUS_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'hurry',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 4,
          spiceLevel: 'spicy',
          tokLevel: 'regular',
          includeOnion: false,
          includeCilantro: true,
        },
        summary: '1× Quick Lunch · 4 Pieces · Spicy · No Onions · Regular Tok',
        requestLines: [
          'Got a 2:00 PM meeting—can I grab four spicy fuchka, skip the onions, cilantro yes, regular tok? Make it snappy!',
          'Quick lunch run! Four spicy shells, NO onions—I have client calls—fresh cilantro and regular tok.',
        ],
        returningRequestLines: [
          'Tight schedule again! Four spicy fuchka, no onions, cilantro, regular tok—appreciate the speed!',
        ],
        clarificationLine:
          'Four shells with Aloo & Chola, cilantro, NO onions, double (2×) green chili, and regular (1×) tok.',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'regular',
          includeOnion: false,
          includeCilantro: true,
        },
        summary: '1× Express Plate · 6 Pieces · Medium · No Onions · Regular Tok',
        requestLines: [
          'Starving after back-to-back calls. Six medium fuchka, hold the onions, keep the cilantro, regular tok!',
        ],
        clarificationLine:
          'Six shells with Aloo & Chola, NO onions, fresh cilantro, medium (1×) chili, and regular (1×) tok.',
      },
    ],
    waitingLines: [
      'Great—I have ten minutes before stand-up, so faster is better!',
      'Checking my inbox while you plate that up. Thanks!',
    ],
    readyLines: [
      'Perfect timing! Hand it over so I can beat the elevator rush.',
      'Awesome, right on schedule—pass it here!',
    ],
    reactions: {
      perfect: [
        'Fast AND dialed in! You just saved my whole afternoon.',
        'Whoa, that hits the spot. Worth sprinting across the street!',
      ],
      good: [
        'Good enough for a quick lunch, though ',
        'Not bad at all—just next time remember ',
      ],
      needsWork: [
        "Come on, I'm on a tight break here—",
        "Ah man, I don't have time to redo lunch, and ",
      ],
    },
  },
  {
    id: 'priya',
    name: 'Priya',
    archetype: 'enthusiastic_foodie',
    personalityId: 'spice_enthusiast',
    titleTag: 'Flavor Enthusiast',
    isRegular: true,
    spawnWeight: 1.2,
    patienceLevel: 'medium',
    tipMultiplier: 1.2,
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'spicy',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      likesBhajaMasala: true,
      likesBlackSalt: true,
      likesFreshMint: true,
      likesNagaChili: true,
      likesDoiFuchka: true,
      preferredChutney: 'extra',
      likesSev: true,
      favoriteLabel: '6pc · Spicy · Extra Tok',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_PRIYA_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_PRIYA_NEUTRAL,
      happyTexture: ASSET_KEYS.CUSTOMER_PRIYA_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'bounce',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'spicy',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Full Fire Plate · 6 Pieces · Spicy · Extra Tok',
        requestLines: [
          'Oh, it smells incredible in here! Hit me with six properly spicy fuchka, onions, cilantro, and extra tangy tok!',
          "Don't hold back on the heat! Six crispy fuchka, double chili, full garnishes, and extra tamarind tok!",
        ],
        returningRequestLines: [
          "I've been dreaming about your green chili kick! Six spicy fuchka with everything and extra tok!",
        ],
        clarificationLine:
          'Six shells stuffed with Aloo & Chola, red onions, cilantro, spicy (2×) green chili, and extra (2×) tamarind tok!',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'spicy',
          tokLevel: 'regular',
          includeOnion: true,
          includeCilantro: false,
        },
        summary: '1× Spicy Onion Plate · 6 Pieces · Spicy · No Cilantro · Regular Tok',
        requestLines: [
          'Switching it up today! Six spicy fuchka with red onions, skip the cilantro, and regular tamarind tok!',
        ],
        clarificationLine:
          'Six shells with Aloo & Chola, red onions, NO cilantro, double (2×) green chili, and regular (1×) tok.',
      },
    ],
    waitingLines: [
      'I can literally hear the shells crackling from here—so excited!',
      'Take care with that tamarind balance—I know you do it right!',
    ],
    readyLines: [
      'YES! Look at the color on that plate—hand it right over!',
      'Oh, that aroma! Slide it across, please!',
    ],
    reactions: {
      perfect: [
        'OH! That heat and tang together?! Absolutely unreal!',
        'Now THAT is proper street-style fuchka! Best bite in the city!',
        'I am officially obsessed. Every single shell was heaven!',
      ],
      good: [
        'Ooh, yummy flavors! Only tiny note—',
        'Really tasty! I would have cheered even louder except ',
      ],
      needsWork: [
        'Aww, I was so hyped for this—',
        "Wait, this doesn't have the punch I asked for—",
      ],
    },
  },
  {
    id: 'theo',
    name: 'Theo',
    archetype: 'budget_student',
    personalityId: 'friendly',
    titleTag: 'University Student',
    isRegular: true,
    spawnWeight: 1.1,
    patienceLevel: 'high',
    tipMultiplier: 0.9,
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'medium',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      likesBlackSalt: true,
      likesBoiledEgg: true,
      likesKhejurGur: true,
      likesDoiFuchka: true,
      likesSev: true,
      favoriteLabel: '4pc · Medium · Extra Tok',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_THEO_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_THEO_NEUTRAL,
      happyTexture: ASSET_KEYS.CUSTOMER_THEO_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'stroll',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 4,
          spiceLevel: 'medium',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Study Snack · 4 Pieces · Medium · Extra Tok',
        requestLines: [
          'Hey! Living on a student budget this week—can I get a four-piece medium fuchka with onions, cilantro, and extra tok?',
          'Just escaped the library! Four medium fuchka with all the toppings and extra tamarind tok, please.',
        ],
        returningRequestLines: [
          'Midterms are brutal, man. Hit me with my four-piece study fuel—medium spice, full garnish, extra tok!',
        ],
        clarificationLine:
          'Four shells with Aloo & Chola, red onions, cilantro, medium (1×) green chili, and extra (2×) tamarind tok.',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 4,
          spiceLevel: 'mild',
          tokLevel: 'regular',
          includeOnion: false,
          includeCilantro: true,
        },
        summary: '1× Mild Snack · 4 Pieces · Mild · No Onions · Regular Tok',
        requestLines: [
          'Yo! Keeping it light today—four mild fuchka, no onions, yes to cilantro, and regular tok.',
        ],
        clarificationLine:
          'Four shells with Aloo & Chola, NO onions, fresh cilantro, mild (0×) chili, and regular (1×) tok.',
      },
    ],
    waitingLines: [
      'No rush, I am literally vibing to lo-fi beats right now.',
      'Sweet, thanks! Best study break spot on campus.',
    ],
    readyLines: [
      'Whoa, clutch! Pass that plate over!',
      'Snack time! Slide it on over!',
    ],
    reactions: {
      perfect: [
        'Yooo, this slaps!! Best four bucks—well, six bucks—all week!',
        'Instant brain boost! Telling my whole dorm about this place!',
      ],
      good: [
        'Pretty solid snack! Just one small thing—',
        'Still gonna demolish this, though ',
      ],
      needsWork: [
        'Uh... wait, I think my order got mixed up—',
        'Aw man, my last snack money—',
      ],
    },
  },
  {
    id: 'eleanor',
    name: 'Eleanor',
    archetype: 'chatty_elder',
    personalityId: 'friendly',
    titleTag: 'Kind Grandmother',
    isRegular: true,
    spawnWeight: 1.05,
    patienceLevel: 'high',
    tipMultiplier: 1.25,
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'mild',
      preferredTok: 'regular',
      prefersOnion: true,
      prefersCilantro: true,
      likesBhajaMasala: true,
      likesBoiledEgg: true,
      likesKhejurGur: true,
      likesDoiFuchka: true,
      preferredDoi: 'extra',
      likesCucumber: true,
      favoriteLabel: '4pc · Mild · Regular Tok',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_ELEANOR_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_ELEANOR_NEUTRAL,
      happyTexture: ASSET_KEYS.CUSTOMER_ELEANOR_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'stroll',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 4,
          spiceLevel: 'mild',
          tokLevel: 'regular',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Gentle Plate · 4 Pieces · Mild · Regular Tok',
        requestLines: [
          'Good afternoon, dear! My granddaughter taught me how to eat these—may I have four mild ones with onions, cilantro, and regular tamarind?',
          'What a lovely little shop you keep! Four mild fuchka with onions, fresh herbs, and regular tok, please.',
        ],
        returningRequestLines: [
          'Hello again, sweetheart! Just my four gentle mild fuchka with onions, cilantro, and regular tok today.',
        ],
        clarificationLine:
          'Four crispy shells with Aloo & Chola, red onions, cilantro, mild (no green chili), and regular (1×) tamarind tok.',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'mild',
          tokLevel: 'extra',
          includeOnion: false,
          includeCilantro: true,
        },
        summary: '1× Mild Tangy · 6 Pieces · Mild · No Onions · Extra Tok',
        requestLines: [
          'I brought my appetite from my garden walk! Six mild fuchka, skip the red onions, add cilantro, and extra tangy tok!',
        ],
        clarificationLine:
          'Six shells with Aloo & Chola, NO onions, fresh cilantro, mild (0× chili), and extra (2×) tamarind tok, dear.',
      },
    ],
    waitingLines: [
      'Take all the time you need, dear—good cooking deserves patience.',
      'Your little marigold garlands always brighten up this corner.',
    ],
    readyLines: [
      'Oh, doesn’t that look dainty! Hand it right across, dear.',
      'My word, what a lovely plate! Right over here, please.',
    ],
    reactions: {
      perfect: [
        'Oh, bless your hands! Crisp as autumn leaves and not too fiery at all!',
        'Simply delightful! I must bring my knitting club here next Tuesday.',
      ],
      good: [
        'Very nice indeed, dear! Just a tiny note—',
        'Lovely effort, sweetheart, though ',
      ],
      needsWork: [
        'Oh my goodness, dear, I am afraid ',
        'Bless you, I think you got a little distracted—',
      ],
    },
  },
  {
    id: 'julian',
    name: 'Julian',
    archetype: 'particular_critic',
    personalityId: 'detail_foodie',
    titleTag: 'Exacting Architect',
    isRegular: false,
    spawnWeight: 0.95,
    patienceLevel: 'low',
    tipMultiplier: 1.35,
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'medium',
      preferredTok: 'regular',
      prefersOnion: true,
      prefersCilantro: false,
      likesBhajaMasala: true,
      likesMustardOil: true,
      likesLime: true,
      favoriteLabel: '6pc · Medium · No Cilantro',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_JULIAN_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_JULIAN_NEUTRAL,
      happyTexture: ASSET_KEYS.CUSTOMER_JULIAN_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'walk',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'regular',
          includeOnion: true,
          includeCilantro: false,
        },
        summary: '1× Precision Plate · 6 Pieces · Medium · No Cilantro · Regular Tok',
        requestLines: [
          'Good day. Six shells—precisely medium chili, diced red onion, absolutely NO cilantro, and regular tamarind tok.',
          'Precision matters in architecture and in snacks. Six medium fuchka, red onions only, no cilantro, regular tok.',
        ],
        returningRequestLines: [
          'You earned a return visit. Six medium fuchka, red onions, strictly no cilantro, regular tok.',
        ],
        clarificationLine:
          'Six filled shells, red onions YES, cilantro NO, medium (1×) green chili, and regular (1×) tok. Exact proportions.',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'spicy',
          tokLevel: 'extra',
          includeOnion: false,
          includeCilantro: true,
        },
        summary: '1× Clean Heat · 6 Pieces · Spicy · No Onions · Extra Tok',
        requestLines: [
          'I am particular about texture. Six spicy fuchka, NO raw onions, fresh cilantro only, and extra tamarind tok.',
        ],
        clarificationLine:
          'Six filled shells, NO red onions, cilantro YES, spicy (2×) green chili, and extra (2×) tamarind tok.',
      },
    ],
    waitingLines: [
      'I appreciate tidy craft. Take a moment to make sure every detail matches.',
      'Clean lines, balanced proportions—that is all I ask.',
    ],
    readyLines: [
      'Let us inspect the craftsmanship. Slide it across.',
      'Ready for review—hand it over, please.',
    ],
    reactions: {
      perfect: [
        'Remarkable discipline! Balanced crunch, exact seasoning—bravo.',
        'Rare to see an order executed with this level of precision. Well earned.',
      ],
      good: [
        'Respectable execution, though one flaw stands out: ',
        'Almost architectural perfection, except ',
      ],
      needsWork: [
        'Hmm. I was quite specific with my specifications—',
        'Unfortunate. Attention to detail slipped here: ',
      ],
    },
  },
  {
    id: 'sofia',
    name: 'Sofia',
    archetype: 'curious_first_timer',
    personalityId: 'first_timer',
    titleTag: 'Curious First-Timer',
    isRegular: false,
    spawnWeight: 1.0,
    patienceLevel: 'high',
    tipMultiplier: 1.1,
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'mild',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      likesFreshMint: true,
      likesKhejurGur: true,
      likesDoiFuchka: true,
      preferredDoi: 'extra',
      likesSev: true,
      likesCucumber: true,
      favoriteLabel: '4pc · Mild · Extra Tok',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_SOFIA_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_SOFIA_NEUTRAL,
      happyTexture: ASSET_KEYS.CUSTOMER_SOFIA_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'bounce',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 4,
          spiceLevel: 'mild',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× First-Timer Tasting · 4 Pieces · Mild · Extra Tok',
        requestLines: [
          "Hi! I've never tried fuchka before—they look so fun! Could I start with four mild ones, onions, cilantro, and extra tamarind sauce?",
          'My roommate raves about these crispy puffs! Four mild fuchka with onions, cilantro, and extra tangy tok, please!',
        ],
        returningRequestLines: [
          'Okay, I am officially hooked now! Four mild fuchka with onions, cilantro, and extra tangy tok again!',
        ],
        clarificationLine:
          'Four crispy shells with Aloo & Chola, red onions, cilantro, mild (0× green chili), and extra (2×) tamarind tok!',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'regular',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Classic Sampler · 6 Pieces · Medium · Regular Tok',
        requestLines: [
          'Feeling brave today! Let me try the full six-piece classic with medium spice, onions, cilantro, and regular tok!',
        ],
        clarificationLine:
          'Six crispy shells with Aloo & Chola, red onions, cilantro, medium (1×) green chili, and regular (1×) tok.',
      },
    ],
    waitingLines: [
      'Wait, do you eat the whole shell in one bite? That sounds awesome!',
      "I'm so excited to try the tamarind dip—it smells tangy and sweet!",
    ],
    readyLines: [
      'WHOA, they look like tiny edible bowls! Hand it over!',
      'Ooh, is that mine?! Slide it right across!',
    ],
    reactions: {
      perfect: [
        'OH MY GOODNESS! How did I live my whole life without fuchka?!',
        'Whoa—crunchy, tangy, savory all at once! I am coming back tomorrow!',
      ],
      good: [
        'Ooh, super fun to eat! Just wondering—',
        'Still pretty delicious for a newbie, though ',
      ],
      needsWork: [
        'Wait... is it supposed to be like this? ',
        'Aw, I was hoping for the full experience, but ',
      ],
    },
  },
  {
    id: 'kenji',
    name: 'Kenji',
    archetype: 'quiet_minimalist',
    personalityId: 'busy_commuter',
    titleTag: 'Calm Minimalist',
    isRegular: false,
    spawnWeight: 0.95,
    patienceLevel: 'medium',
    tipMultiplier: 1.1,
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'mild',
      preferredTok: 'regular',
      prefersOnion: false,
      prefersCilantro: false,
      likesMustardOil: true,
      likesLime: true,
      favoriteLabel: '4pc · Mild · Plain Garnish',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_KENJI_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_KENJI_EXPLAINING,
      happyTexture: ASSET_KEYS.CUSTOMER_KENJI_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'quiet',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 4,
          spiceLevel: 'mild',
          tokLevel: 'regular',
          includeOnion: false,
          includeCilantro: false,
        },
        summary: '1× Minimal Plate · 4 Pieces · Mild · No Onion · No Cilantro · Regular Tok',
        requestLines: [
          'Hello. Four pieces. Mild. No onions, no cilantro. Regular tok.',
          'Simple plate today. Four mild fuchka, potato filling only, regular tok.',
        ],
        returningRequestLines: [
          'Hello again. Four mild, clean—no onions, no cilantro. Regular tok.',
        ],
        clarificationLine:
          'Four filled shells. Zero onions, zero cilantro, zero chili (mild). Regular (1×) tamarind tok.',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'regular',
          includeOnion: false,
          includeCilantro: true,
        },
        summary: '1× Clean Classic · 6 Pieces · Medium · No Onion · Regular Tok',
        requestLines: [
          'Six pieces. Medium heat. Cilantro, no onions. Regular tok.',
        ],
        clarificationLine:
          'Six filled shells, fresh cilantro, NO onions, medium (1×) green chili, regular (1×) tok.',
      },
    ],
    waitingLines: [
      'Thank you.',
      'Peaceful shop. I will wait quietly.',
    ],
    readyLines: [
      'Ready. Thank you.',
      'Looks clean. Please pass it over.',
    ],
    reactions: {
      perfect: [
        'Clean. Crisp. Balanced. Thank you.',
        'Very good. Exactly enough, nothing extra.',
      ],
      good: [
        'Good. One small detail—',
        'Close. Next time, ',
      ],
      needsWork: [
        'Not what I asked for. ',
        'Too cluttered. ',
      ],
    },
  },
  {
    id: 'hannah',
    name: 'Hannah',
    archetype: 'indecisive_creative',
    personalityId: 'detail_foodie',
    titleTag: 'Neighborhood Illustrator',
    isRegular: false,
    spawnWeight: 1.0,
    patienceLevel: 'high',
    tipMultiplier: 1.15,
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'medium',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: false,
      likesBhajaMasala: true,
      likesBlackSalt: true,
      likesFreshMint: true,
      likesLime: true,
      likesDoiFuchka: true,
      preferredChutney: 'extra',
      likesCucumber: true,
      favoriteLabel: '6pc · Medium · No Cilantro',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_HANNAH_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_HANNAH_EXPLAINING,
      happyTexture: ASSET_KEYS.CUSTOMER_HANNAH_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'stroll',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: false,
        },
        summary: '1× Sketchbook Plate · 6 Pieces · Medium · No Cilantro · Extra Tok',
        requestLines: [
          'Hmm, four or six? Wait—six! Medium spice, red onions... oh, skip the cilantro! And definitely extra tangy tok!',
          'Ooh, everything sounds good... okay, committing: six medium fuchka, onions yes, no cilantro, extra tamarind tok!',
        ],
        returningRequestLines: [
          'I promised myself I would decide fast today! Six medium fuchka, onions, no cilantro, extra tok—final answer!',
        ],
        clarificationLine:
          'Six shells with Aloo & Chola, red onions, NO cilantro, medium (1×) green chili, and extra (2×) tamarind tok!',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 4,
          spiceLevel: 'spicy',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Bold Bite · 4 Pieces · Spicy · Extra Tok',
        requestLines: [
          'Maybe mild? No, wait—I need inspiration! Give me four spicy fuchka with onions, cilantro, and extra tok!',
        ],
        clarificationLine:
          'Four filled shells, red onions, cilantro, spicy (2×) green chili, and extra (2×) tamarind tok!',
      },
    ],
    waitingLines: [
      'Phew, glad I picked that! The colors of your bowls are so pretty, by the way.',
      'I might sketch your tamarind pot in my notebook while I wait!',
    ],
    readyLines: [
      'Ooh, it looks like a painting! Hand it right across!',
      'Yay, I made the right choice! Slide it over!',
    ],
    reactions: {
      perfect: [
        'OH YES! I am SO glad I chose this—every bite is vibrant!',
        'Wait, that crunch just cured my art block! Thank you!',
      ],
      good: [
        'Ooh, still super cute and tasty! Just tiny thing—',
        'Almost exactly what I pictured, except ',
      ],
      needsWork: [
        'Oh no, did I confuse you with all my changing minds? ',
        'Hmm, I think we got tangled up—',
      ],
    },
  },
  {
    id: 'amara',
    name: 'Amara',
    archetype: 'neighborhood_bookseller',
    personalityId: 'regular',
    titleTag: 'Corner Bookseller',
    isRegular: true,
    spawnWeight: 1.15,
    patienceLevel: 'high',
    tipMultiplier: 1.25,
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'medium',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      likesBhajaMasala: true,
      likesBoiledEgg: true,
      likesKhejurGur: true,
      likesDoiFuchka: true,
      preferredDoi: 'extra',
      likesSev: true,
      favoriteLabel: '6pc · Medium · Extra Tok',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_AMARA_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_AMARA_NEUTRAL,
      happyTexture: ASSET_KEYS.CUSTOMER_AMARA_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'walk',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'medium',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Bookseller Favorite · 6 Pieces · Medium · Extra Tok',
        requestLines: [
          'Hello neighbor! Stepped away from the bookshop for six classic medium fuchka—full garnish and extra tamarind tok, please!',
          'What a cheerful afternoon! Six medium-spice fuchka with onions, cilantro, and extra tangy tok, if you please.',
        ],
        returningRequestLines: [
          'Good to see my favorite chef! Six medium fuchka with everything and extra tok to keep the bookshop running!',
        ],
        clarificationLine:
          'Six crispy shells with Aloo & Chola, red onions, cilantro, medium (1×) green chili, and extra (2×) tamarind tok.',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'spicy',
          tokLevel: 'regular',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Spiced Chapter · 6 Pieces · Spicy · Regular Tok',
        requestLines: [
          'Feeling bold after unpacking crates all morning! Six spicy fuchka, onions, cilantro, and regular tok!',
        ],
        clarificationLine:
          'Six crispy shells with Aloo & Chola, red onions, cilantro, spicy (2×) green chili, and regular (1×) tok.',
      },
    ],
    waitingLines: [
      'No rush at all—I left a sign on the bookshop door for ten minutes!',
      'This street feels twice as lively since your counter opened.',
    ],
    readyLines: [
      'Wonderful! Hand that gorgeous plate right over, neighbor!',
      'Oh, you spoil me—slide it right across!',
    ],
    reactions: {
      perfect: [
        'Pure joy on a leaf plate! Sending my bookshop regulars your way!',
        'Warm, crisp, and bursting with flavor—thank you, neighbor!',
      ],
      good: [
        'Still lovely as always! Just one tiny detail—',
        'Very tasty, neighbor—just noticed ',
      ],
      needsWork: [
        'Oh goodness, busy shift today? ',
        'Hmm, something seems amiss on this plate—',
      ],
    },
  },
  {
    id: 'liam',
    name: 'Liam',
    archetype: 'humorous_local',
    personalityId: 'spice_enthusiast',
    titleTag: 'Jovial Neighborhood Local',
    isRegular: true,
    spawnWeight: 1.1,
    patienceLevel: 'high',
    tipMultiplier: 1.15,
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'spicy',
      preferredTok: 'regular',
      prefersOnion: true,
      prefersCilantro: true,
      likesBlackSalt: true,
      likesBoiledEgg: true,
      likesNagaChili: true,
      favoriteLabel: '6pc · Spicy · Regular Tok',
    },
    visuals: {
      neutralTexture: ASSET_KEYS.CUSTOMER_LIAM_NEUTRAL,
      explainingTexture: ASSET_KEYS.CUSTOMER_LIAM_NEUTRAL,
      happyTexture: ASSET_KEYS.CUSTOMER_LIAM_HAPPY,
      originX: 0.5,
      baseScale: 0.78,
      entranceStyle: 'walk',
    },
    orderVariants: [
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 6,
          spiceLevel: 'spicy',
          tokLevel: 'regular',
          includeOnion: true,
          includeCilantro: true,
        },
        summary: '1× Crispy Domes · 6 Pieces · Spicy · Regular Tok',
        requestLines: [
          'Evening—or afternoon! Hit me with six crispy domes of spicy joy, full onions, cilantro, and regular tamarind tok!',
          'Doctor prescribed more crunch in my diet. Six spicy fuchka with onions, cilantro, and regular tok!',
        ],
        returningRequestLines: [
          'Back for my daily crunch prescription! Six spicy fuchka, full toppings, regular tok!',
        ],
        clarificationLine:
          'Six crispy shells, Aloo & Chola, red onions, cilantro, spicy (2×) green chili, and regular (1×) tok.',
      },
      {
        spec: {
          dish: 'classic_fuchka',
          pieceCount: 4,
          spiceLevel: 'medium',
          tokLevel: 'extra',
          includeOnion: true,
          includeCilantro: false,
        },
        summary: '1× Four-Piece Tang · 4 Pieces · Medium · No Cilantro · Extra Tok',
        requestLines: [
          'Just a quick four-piece pit stop—medium heat, red onions, skip the green leafy cilantro, and extra tangy tok!',
        ],
        clarificationLine:
          'Four filled shells, red onions, NO cilantro, medium (1×) green chili, and extra (2×) tamarind tok.',
      },
    ],
    waitingLines: [
      'Take your time—I am professionally trained at waiting near good food.',
      'If I smell any more tamarind, I might order a second plate!',
    ],
    readyLines: [
      'Aha! The crispy domes have arrived—pass them over!',
      'Now that is a sight for hungry eyes! Slide it here!',
    ],
    reactions: {
      perfect: [
        'HAHA, YES! That crunch echoed down the whole block! Top notch!',
        'Ten out of ten—if these were any fresher, they would still be frying!',
      ],
      good: [
        'Still pretty darn good! Just one little quirk—',
        'Solid plate, chef! Only tiny thing: ',
      ],
      needsWork: [
        'Whoa now, chef, I think you pulled a fast one on me—',
        'Hold the phone—this plate is missing the magic because ',
      ],
    },
  },
];

const ROSTER_BY_ID = new Map<string, CustomerDefinition>(
  CUSTOMER_ROSTER.map((character) => [character.id, character]),
);

export function getCustomerById(customerId: string): CustomerDefinition {
  return ROSTER_BY_ID.get(customerId) ?? CUSTOMER_ROSTER[0]!;
}
