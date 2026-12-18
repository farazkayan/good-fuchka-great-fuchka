import { ASSET_KEYS } from '../assets/assetManifest';
import type { CustomerDefinition } from './customerTypes';
import { EXPANDED_SIGNATURE_BY_ID } from './signatureCustomers';
import { resolveProceduralResidentById } from './proceduralPopulation';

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
    neighborhoodNote: 'Stops by after her morning walks; swears extra tangy tok fixes any week.',
    isRegular: true,
    spawnWeight: 1.35,
    patienceLevel: 'high',
    tipMultiplier: 1.0,
    behaviorTraits: {
      accuracySensitivity: 0.95,
      repeatVisitTendency: 1.35,
      dialogueExpressiveness: 'warm',
      complexityAffinity: 1.0,
      curiosityLevel: 0.45,
    },
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'medium',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      preferredDish: 'either',
      likesBhajaMasala: true,
      likesBoiledEgg: true,
      likesLime: true,
      likesDoiFuchka: true,
      likesSev: true,
      favoriteLabel: '6pc · Medium · Extra Tok',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Hi! I walk past every day—finally stopping in!',
        'Hello! This corner smells wonderful.',
      ],
      returningHappyOpeners: [
        'Good to see you again! Last plate hit the spot.',
        'Back on my walk—your counter never disappoints!',
      ],
      returningUsualOpeners: [
        'Back again for my usual!',
        'You already know my weak spot—my regular plate!',
      ],
      returningAfterMistakeOpeners: [
        'Hi again! Ready to give my favourite another go today.',
      ],
      tryingNewOpeners: [
        'Good to see you! Feeling like mixing things up today—',
        'Back again, and I want to try something fresh today—',
      ],
      doiExcitedOpeners: [
        'Ooh, chilled Doi Fuchka sounds perfect for my walk!',
      ],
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
    neighborhoodNote: 'Records neighborhood snack reviews on a pocket mic; lives for crisp shells & fire.',
    isRegular: true,
    spawnWeight: 1.25,
    patienceLevel: 'high',
    tipMultiplier: 1.15,
    behaviorTraits: {
      accuracySensitivity: 1.05,
      repeatVisitTendency: 1.25,
      dialogueExpressiveness: 'vivid',
      complexityAffinity: 1.18,
      curiosityLevel: 0.72,
    },
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'spicy',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      preferredDish: 'classic_fuchka',
      likesBhajaMasala: true,
      likesBlackSalt: true,
      likesMustardOil: true,
      likesNagaChili: true,
      favoriteLabel: '6pc · Spicy · Extra Tok',
    },
    voiceLines: {
      firstVisitOpeners: [
        '*clicks mic* Recording for The Crunch Report!',
        'Psst—testing your crunch acoustics for my podcast!',
      ],
      returningHappyOpeners: [
        '*taps mic* Listeners loved last episode—I am back!',
        'Live from my favourite counter again!',
      ],
      returningUsualOpeners: [
        'Follow-up crunch audit! My usual spicy order—',
        'Back on air for my go-to fire plate—',
      ],
      returningAfterMistakeOpeners: [
        'Redemption episode today—let us nail the crunch!',
      ],
      tryingNewOpeners: [
        'Bonus segment for the show! Trying something bold—',
        'Breaking news on The Crunch Report: switching flavors—',
      ],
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
    neighborhoodNote: 'Sprints over between client calls; strictly skips raw onions and values brisk pacing.',
    isRegular: false,
    spawnWeight: 1.0,
    patienceLevel: 'low',
    tipMultiplier: 1.05,
    behaviorTraits: {
      accuracySensitivity: 1.08,
      repeatVisitTendency: 1.05,
      dialogueExpressiveness: 'terse',
      complexityAffinity: 0.82,
      curiosityLevel: 0.35,
    },
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'spicy',
      preferredTok: 'regular',
      prefersOnion: false,
      prefersCilantro: true,
      preferredDish: 'classic_fuchka',
      likesBlackSalt: true,
      likesMustardOil: true,
      likesLime: true,
      favoriteLabel: '4pc · Spicy · No Onions',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Ten minutes between calls—quick order:',
        'Short lunch window. Keep it snappy:',
      ],
      returningHappyOpeners: [
        'Fast service last time—back before my next call!',
        'Quick repeat run—you nailed the timing before.',
      ],
      returningUsualOpeners: [
        'Tight schedule again—my usual quick plate:',
        'Same lunch-break order, please—in a rush!',
      ],
      returningAfterMistakeOpeners: [
        'Tight break again—let us get every detail right today:',
      ],
      tryingNewOpeners: [
        'Switching up my lunch run—quick request:',
      ],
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
    neighborhoodNote: 'Chases bold green-chili heat and tangy chutney; brings infectious energy to the lane.',
    isRegular: true,
    spawnWeight: 1.2,
    patienceLevel: 'medium',
    tipMultiplier: 1.2,
    behaviorTraits: {
      accuracySensitivity: 1.05,
      repeatVisitTendency: 1.25,
      dialogueExpressiveness: 'vivid',
      complexityAffinity: 1.15,
      curiosityLevel: 0.78,
    },
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'spicy',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      preferredDish: 'either',
      likesBhajaMasala: true,
      likesBlackSalt: true,
      likesFreshMint: true,
      likesNagaChili: true,
      likesDoiFuchka: true,
      preferredChutney: 'extra',
      likesSev: true,
      favoriteLabel: '6pc · Spicy · Extra Tok',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Oh, the chili aroma pulled me right in!',
        'Hi! Heard you do proper bold street flavors!',
      ],
      returningHappyOpeners: [
        'Still thinking about that spice kick from last time!',
        'Back for more—your heat balance is unmatched!',
      ],
      returningUsualOpeners: [
        'You know why I am here—my usual fiery plate!',
        'Hit me with my go-to spicy order again!',
      ],
      returningAfterMistakeOpeners: [
        'Giving the heat another shot today—bring the punch!',
      ],
      tryingNewOpeners: [
        'Ooh, I want to shake up my flavor game today—',
        'Feeling adventurous! Let me try something new—',
      ],
      doiExcitedOpeners: [
        'Ooh, sweet chilled Doi with tangy chutney? Yes please!',
      ],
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
    neighborhoodNote: 'Escapes the campus library for four-piece snack breaks; loves hearty egg & sweet-tangy bites.',
    isRegular: true,
    spawnWeight: 1.1,
    patienceLevel: 'high',
    tipMultiplier: 0.9,
    behaviorTraits: {
      accuracySensitivity: 0.88,
      repeatVisitTendency: 1.2,
      dialogueExpressiveness: 'warm',
      complexityAffinity: 0.9,
      curiosityLevel: 0.65,
    },
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'medium',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      preferredDish: 'either',
      likesBlackSalt: true,
      likesBoiledEgg: true,
      likesKhejurGur: true,
      likesDoiFuchka: true,
      likesSev: true,
      favoriteLabel: '4pc · Medium · Extra Tok',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Hey! Just escaped the library—need snack fuel!',
        'Yo! Campus friends said this spot is legit.',
      ],
      returningHappyOpeners: [
        'Back from lecture! Last plate kept me awake all night.',
        'Hey chef! Ready for another study break.',
      ],
      returningUsualOpeners: [
        'Midterms are rough—my usual study fuel, please!',
        'Same go-to snack plate as last time!',
      ],
      returningAfterMistakeOpeners: [
        'Back from class! Hoping we nail the snack run today—',
      ],
      tryingNewOpeners: [
        'Got a tiny bit of extra snack budget—trying something new:',
        'Switching up my study snack today—',
      ],
      doiExcitedOpeners: [
        'Ooh, Doi Fuchka sounds like peak post-exam comfort food!',
      ],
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
    neighborhoodNote: 'Strolls over after tending her balcony flowers; adores mild flavors and extra chilled sweet doi.',
    isRegular: true,
    spawnWeight: 1.05,
    patienceLevel: 'high',
    tipMultiplier: 1.25,
    behaviorTraits: {
      accuracySensitivity: 0.88,
      repeatVisitTendency: 1.25,
      dialogueExpressiveness: 'warm',
      complexityAffinity: 0.88,
      curiosityLevel: 0.42,
    },
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'mild',
      preferredTok: 'regular',
      prefersOnion: true,
      prefersCilantro: true,
      preferredDish: 'doi_fuchka',
      likesBhajaMasala: true,
      likesBoiledEgg: true,
      likesKhejurGur: true,
      likesDoiFuchka: true,
      preferredDoi: 'extra',
      likesCucumber: true,
      favoriteLabel: '4pc · Mild · Sweet Doi / Regular Tok',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Good afternoon, dear! What a tidy little shop.',
        'Hello, sweetheart! My granddaughter recommended you.',
      ],
      returningHappyOpeners: [
        'Hello again, dear! Your last plate was so gentle and crisp.',
        'Lovely to see you! I brought my appetite from the garden.',
      ],
      returningUsualOpeners: [
        'Just my usual gentle plate today, sweetheart—',
        'Hello, dear! Same comforting order as before—',
      ],
      returningAfterMistakeOpeners: [
        'Hello, dear! No worries about last time—let us try again:',
      ],
      tryingNewOpeners: [
        'Feeling a little adventurous after my walk, dear—',
      ],
      doiExcitedOpeners: [
        'Oh, chilled Doi Fuchka! Nothing beats cool sweet yogurt, dear.',
      ],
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
    neighborhoodNote: 'Designs civic spaces nearby; inspects every garnish and tips generously for exact execution.',
    isRegular: false,
    spawnWeight: 0.95,
    patienceLevel: 'low',
    tipMultiplier: 1.35,
    behaviorTraits: {
      accuracySensitivity: 1.22,
      repeatVisitTendency: 0.9,
      dialogueExpressiveness: 'concise',
      complexityAffinity: 1.32,
      curiosityLevel: 0.55,
    },
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'medium',
      preferredTok: 'regular',
      prefersOnion: true,
      prefersCilantro: false,
      preferredDish: 'classic_fuchka',
      likesBhajaMasala: true,
      likesMustardOil: true,
      likesLime: true,
      favoriteLabel: '6pc · Medium · No Cilantro',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Good day. Let us see how your craft holds up:',
        'Precision matters in snacks too. My specifications:',
      ],
      returningHappyOpeners: [
        'Your last plate showed real discipline. Today:',
        'You earned a return visit. Here is my order:',
      ],
      returningUsualOpeners: [
        'Same exact specifications as before:',
        'Back for my standard plate—no shortcuts:',
      ],
      returningAfterMistakeOpeners: [
        'Giving your kitchen a second review. Exact specs today:',
      ],
      tryingNewOpeners: [
        'Testing a different balance of textures today:',
      ],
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
    neighborhoodNote: 'New to the neighborhood and delighted by crispy street snacks—especially cool Doi Fuchka.',
    isRegular: false,
    spawnWeight: 1.0,
    patienceLevel: 'high',
    tipMultiplier: 1.1,
    behaviorTraits: {
      accuracySensitivity: 0.85,
      repeatVisitTendency: 1.05,
      dialogueExpressiveness: 'vivid',
      complexityAffinity: 0.78,
      curiosityLevel: 0.9,
    },
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'mild',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      preferredDish: 'doi_fuchka',
      likesFreshMint: true,
      likesKhejurGur: true,
      likesDoiFuchka: true,
      preferredDoi: 'extra',
      likesSev: true,
      likesCucumber: true,
      favoriteLabel: '4pc · Mild · Sweet Doi / Extra Tok',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Hi! I have never tried fuchka before—excited to start!',
        'Ooh, these crispy shells look so fun! First time here—',
      ],
      returningHappyOpeners: [
        'Okay, I am officially hooked after last time!',
        'Back again! Still dreaming about my last plate!',
      ],
      returningUsualOpeners: [
        'Back for my favourite beginner plate again!',
        'I cannot resist—same order as before, please!',
      ],
      returningAfterMistakeOpeners: [
        'Hi! Excited to try again—I know it is going to be great!',
      ],
      tryingNewOpeners: [
        'Feeling brave today—I want to try something new!',
        'Ooh, ready to explore more of your menu!',
      ],
      doiExcitedOpeners: [
        'Wait—sweet yogurt AND crunchy shells?! I have to try Doi Fuchka!',
      ],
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
    neighborhoodNote: 'Bookbinder down the lane; prefers uncluttered mild plates with zero extra garnish.',
    isRegular: false,
    spawnWeight: 0.95,
    patienceLevel: 'medium',
    tipMultiplier: 1.1,
    behaviorTraits: {
      accuracySensitivity: 1.15,
      repeatVisitTendency: 0.95,
      dialogueExpressiveness: 'terse',
      complexityAffinity: 0.72,
      curiosityLevel: 0.3,
    },
    preferences: {
      preferredPieceCount: 4,
      preferredSpice: 'mild',
      preferredTok: 'regular',
      prefersOnion: false,
      prefersCilantro: false,
      preferredDish: 'classic_fuchka',
      likesMustardOil: true,
      likesLime: true,
      favoriteLabel: '4pc · Mild · Plain Garnish',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Hello. Simple plate today.',
        'Good afternoon. Clean order, please.',
      ],
      returningHappyOpeners: [
        'Hello again. Last plate was well balanced.',
        'Back for a quiet snack. Clean flavors.',
      ],
      returningUsualOpeners: [
        'Hello again. My usual simple plate.',
        'Same uncluttered order, please.',
      ],
      returningAfterMistakeOpeners: [
        'Hello. Simpler this time, please.',
      ],
      tryingNewOpeners: [
        'One subtle change today.',
      ],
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
    neighborhoodNote: 'Sketches street-food stalls in her notebook; loves vivid citrus, mint, and Doi toppings—never cilantro.',
    isRegular: false,
    spawnWeight: 1.0,
    patienceLevel: 'high',
    tipMultiplier: 1.15,
    behaviorTraits: {
      accuracySensitivity: 1.12,
      repeatVisitTendency: 1.0,
      dialogueExpressiveness: 'vivid',
      complexityAffinity: 1.25,
      curiosityLevel: 0.85,
    },
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'medium',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: false,
      preferredDish: 'either',
      likesBhajaMasala: true,
      likesBlackSalt: true,
      likesFreshMint: true,
      likesLime: true,
      likesDoiFuchka: true,
      preferredChutney: 'extra',
      likesCucumber: true,
      favoriteLabel: '6pc · Medium · No Cilantro',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Ooh, your spice bowls look like a watercolor palette!',
        'Hmm, everything looks good—okay, committing!',
      ],
      returningHappyOpeners: [
        'Back with my sketchbook! Last plate gave me great ideas.',
        'I promised myself I would decide fast today!',
      ],
      returningUsualOpeners: [
        'No overthinking today—my usual plate, final answer!',
        'Sticking with my favourite combination!',
      ],
      returningAfterMistakeOpeners: [
        'Let us keep the details crystal clear today—',
      ],
      tryingNewOpeners: [
        'Need fresh flavor inspiration—switching it up today!',
        'Ooh, sketching a new combo in my head:',
      ],
      doiExcitedOpeners: [
        'Chilled Doi Fuchka looks like art on a leaf plate!',
      ],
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
    neighborhoodNote: 'Runs the indie bookshop across the lane; pops out between deliveries for classic or Doi plates.',
    isRegular: true,
    spawnWeight: 1.15,
    patienceLevel: 'high',
    tipMultiplier: 1.25,
    behaviorTraits: {
      accuracySensitivity: 0.96,
      repeatVisitTendency: 1.3,
      dialogueExpressiveness: 'warm',
      complexityAffinity: 1.05,
      curiosityLevel: 0.62,
    },
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'medium',
      preferredTok: 'extra',
      prefersOnion: true,
      prefersCilantro: true,
      preferredDish: 'either',
      likesBhajaMasala: true,
      likesBoiledEgg: true,
      likesKhejurGur: true,
      likesDoiFuchka: true,
      preferredDoi: 'extra',
      likesSev: true,
      favoriteLabel: '6pc · Medium · Extra Tok',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Hello neighbor! Stepped out of the bookshop to say hi.',
        'What a cheerful counter you have built on our corner!',
      ],
      returningHappyOpeners: [
        'Good to see my favourite chef! Last plate made my afternoon.',
        'Flipped the back-in-ten sign at the bookshop for you!',
      ],
      returningUsualOpeners: [
        'My usual bookshop-break plate, neighbor!',
        'Same faithful favourite to keep me shelving books—',
      ],
      returningAfterMistakeOpeners: [
        'Busy shifts happen, neighbor! Ready for a fresh chapter today—',
      ],
      tryingNewOpeners: [
        'Turning a new page on the menu today, neighbor—',
        'Stepping outside my usual chapter—',
      ],
      doiExcitedOpeners: [
        'A cool plate of Doi Fuchka between book deliveries sounds heavenly!',
      ],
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
    neighborhoodNote: 'Calls fuchka "crispy domes of joy"; loves spicy classics, boiled egg, and joking at the counter.',
    isRegular: true,
    spawnWeight: 1.1,
    patienceLevel: 'high',
    tipMultiplier: 1.15,
    behaviorTraits: {
      accuracySensitivity: 0.92,
      repeatVisitTendency: 1.22,
      dialogueExpressiveness: 'vivid',
      complexityAffinity: 1.0,
      curiosityLevel: 0.58,
    },
    preferences: {
      preferredPieceCount: 6,
      preferredSpice: 'spicy',
      preferredTok: 'regular',
      prefersOnion: true,
      prefersCilantro: true,
      preferredDish: 'classic_fuchka',
      likesBlackSalt: true,
      likesBoiledEgg: true,
      likesNagaChili: true,
      favoriteLabel: '6pc · Spicy · Regular Tok',
    },
    voiceLines: {
      firstVisitOpeners: [
        'Doctor prescribed more crunch in my diet!',
        'Afternoon, chef! Ready for some crispy domes of joy!',
      ],
      returningHappyOpeners: [
        'Haha, back again! Still grinning about last plate!',
        'You ruined all other snacks on this block for me!',
      ],
      returningUsualOpeners: [
        'Back for my daily crunch prescription—the usual!',
        'Same spicy classics, chef—do not mess with perfection!',
      ],
      returningAfterMistakeOpeners: [
        'Alright chef, let us get my crunch prescription dialed in today!',
      ],
      tryingNewOpeners: [
        'Feeling bold today, chef—let us shake up the usual:',
      ],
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
  const original = ROSTER_BY_ID.get(customerId);
  if (original) return original;

  const signature = EXPANDED_SIGNATURE_BY_ID.get(customerId);
  if (signature) return signature;

  const procedural = resolveProceduralResidentById(customerId);
  if (procedural) return procedural;

  return CUSTOMER_ROSTER[0]!;
}
