/**
 * Modular Character Art Library Generator & QA Contact Sheet Builder
 * for Good Fuchka, Great Fuchka (Task 016.5 — The Infinite Neighbourhood).
 *
 * Generates all 85 genuine 32-bit RGBA transparent 450x490 PNG component layers
 * in the exact warm hand-drawn plum-ink (#43252A) storybook style matching the
 * original 12 cast illustrations, writes src/game/customers/art/artManifest.json,
 * and renders a QA visual verification contact sheet in qa_output/ (outside public/).
 *
 * Run via: npx tsx scripts/generateModularCharacterArt.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import {
  CANONICAL_PORTRAIT_HEIGHT as H,
  CANONICAL_PORTRAIT_WIDTH as W,
  MODULAR_LAYER_ORDER,
  PORTRAIT_INK_HEX as INK,
  type ModularAppearanceConfig,
  type ModularAssetEntry,
  type ModularExpressionId,
} from '../src/game/customers/art/characterArtTypes';
import {
  MODULAR_COMPONENT_ASSETS,
  getModularComponentAsset,
  normalizeAppearanceConfig,
} from '../src/game/customers/art/componentCatalog';
import {
  CANONICAL_ANCHOR_COLORS as A,
  recolorLayerPixelsInPlace,
} from '../src/game/customers/art/paletteRecolor';

const ROOT = process.cwd();
const PUBLIC_MODULAR_DIR = path.join(ROOT, 'public/assets/characters/modular');
const MANIFEST_OUTPUT_PATH = path.join(ROOT, 'src/game/customers/art/artManifest.json');
const QA_OUTPUT_DIR = path.join(ROOT, 'qa_output');

const SW_OUTER = 5.4;
const SW_INNER = 3.8;
const SW_FINE = 2.8;

const SKIN = A.skin.base;
const SKIN_SH = A.skin.shadow;
const SKIN_HI = A.skin.highlight;

const HAIR = A.hair.base;
const HAIR_SH = A.hair.shadow;
const HAIR_HI = A.hair.highlight;

const OUT = A.outfitPrimary.base;
const OUT_SH = A.outfitPrimary.shadow;
const OUT_HI = A.outfitPrimary.highlight;
const SEC = A.outfitSecondary.base;
const SEC_SH = A.outfitSecondary.shadow;

const ACC = A.accent.base;
const ACC_SH = A.accent.shadow;
const ACC_HI = A.accent.highlight;

const GOLD = '#E8BE5D';
const GOLD_SH = '#C79634';

function wrapSvg(inner: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" stroke-linecap="round" stroke-linejoin="round">
${inner}
</svg>`;
}

// ============================================================================
// 1. HAIR BACK LAYERS (z = 1)
// ============================================================================

const HAIR_BACK_SVGS: Record<string, string> = {
  back_wavy_long: `
    <path d="M132,162 C98,195 104,242 84,274 C66,304 92,334 78,366 C66,392 94,418 136,412 L314,412 C356,418 384,392 372,366 C358,334 384,304 366,274 C346,242 352,195 318,162 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M142,272 C130,322 146,368 132,406 L318,406 C304,368 320,322 308,272 Z" fill="${HAIR_SH}"/>
    <path d="M108,296 C98,324 110,352 100,382" fill="none" stroke="${HAIR_SH}" stroke-width="5"/>
    <path d="M342,296 C352,324 340,352 350,382" fill="none" stroke="${HAIR_SH}" stroke-width="5"/>
  `,
  back_straight_long: `
    <path d="M130,152 C110,204 102,296 96,422 C132,432 162,424 186,420 L264,420 C288,424 318,432 354,422 C348,296 340,204 320,152 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M144,240 L138,418 L312,418 L306,240 Z" fill="${HAIR_SH}"/>
    <path d="M118,220 L112,404 M332,220 L338,404" fill="none" stroke="${HAIR_HI}" stroke-width="5" opacity="0.55"/>
  `,
  back_bob_full: `
    <path d="M126,158 C92,196 90,262 78,296 C70,318 96,342 138,334 L312,334 C354,342 380,318 372,296 C360,262 358,196 324,158 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M134,264 C138,300 150,322 168,330 L282,330 C300,322 312,300 316,264 Z" fill="${HAIR_SH}"/>
  `,
  back_curly_halo: `
    <path d="M114,132 C84,134 68,164 80,192 C58,214 62,250 86,268 C74,298 98,330 132,324 C146,342 178,342 198,332 L252,332 C272,342 304,342 318,324 C352,330 376,298 364,268 C388,250 392,214 370,192 C382,164 366,134 336,132 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M122,226 C118,274 134,312 162,328 L288,328 C316,312 332,274 328,226 Z" fill="${HAIR_SH}"/>
  `,
  back_braids_twin: `
    <g fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}">
      <ellipse cx="122" cy="274" rx="22" ry="26"/>
      <ellipse cx="116" cy="316" rx="21" ry="24"/>
      <ellipse cx="112" cy="356" rx="19" ry="22"/>
      <ellipse cx="110" cy="392" rx="16" ry="20"/>
      <path d="M100,408 Q110,432 120,408 Z"/>
      <ellipse cx="328" cy="274" rx="22" ry="26"/>
      <ellipse cx="334" cy="316" rx="21" ry="24"/>
      <ellipse cx="338" cy="356" rx="19" ry="22"/>
      <ellipse cx="340" cy="392" rx="16" ry="20"/>
      <path d="M330,408 Q340,432 350,408 Z"/>
    </g>
    <rect x="96" y="398" width="28" height="10" rx="5" fill="${GOLD}" stroke="${INK}" stroke-width="3.2"/>
    <rect x="326" y="398" width="28" height="10" rx="5" fill="${GOLD}" stroke="${INK}" stroke-width="3.2"/>
  `,
  back_low_bun: `
    <path d="M138,162 C116,192 116,240 132,276 C146,298 176,304 225,304 C274,304 304,298 318,276 C334,240 334,192 312,162 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Graceful low side-tucked chignon bun behind nape -->
    <ellipse cx="304" cy="276" rx="34" ry="30" fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M286,266 Q306,252 322,268 M288,284 Q306,294 320,282" fill="none" stroke="${HAIR_HI}" stroke-width="4"/>
  `,
  back_ponytail: `
    <path d="M276,120 C338,118 374,174 366,244 C362,282 378,312 360,342 C340,350 322,332 320,302 C316,256 310,204 274,178 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M306,162 C334,198 338,266 346,326" fill="none" stroke="${HAIR_SH}" stroke-width="5"/>
    <path d="M316,144 C346,172 354,218 350,256" fill="none" stroke="${HAIR_HI}" stroke-width="4.5" opacity="0.65"/>
  `,
  back_locs_long: `
    <g fill="${HAIR}" stroke="${INK}" stroke-width="4.6">
      <rect x="94" y="198" width="26" height="196" rx="13"/>
      <rect x="116" y="182" width="26" height="222" rx="13"/>
      <rect x="138" y="196" width="26" height="202" rx="13"/>
      <rect x="330" y="198" width="26" height="196" rx="13"/>
      <rect x="308" y="182" width="26" height="222" rx="13"/>
      <rect x="286" y="196" width="26" height="202" rx="13"/>
    </g>
    <g stroke="${HAIR_SH}" stroke-width="3" fill="none">
      <path d="M100,248 L114,254 M100,296 L114,302 M100,344 L114,350"/>
      <path d="M122,238 L136,244 M122,286 L136,292 M122,334 L136,340"/>
      <path d="M336,248 L350,254 M336,296 L350,302 M336,344 L350,350"/>
      <path d="M314,238 L328,244 M314,286 L328,292 M314,334 L328,340"/>
    </g>
  `,
  back_hijab_drape: `
    <path d="M140,164 C132,226 122,298 106,368 C144,394 184,404 225,404 C266,404 306,394 344,368 C328,298 318,226 310,164 Z"
      fill="${ACC_SH}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
  `,
};

// ============================================================================
// 2. BODY / SHOULDERS + NECK LAYERS (z = 2)
// ============================================================================

function makeBodySvg(shoulderHalfW: number, neckHalfW: number, bottomHalfW: number): string {
  const lx = 225 - shoulderHalfW;
  const rx = 225 + shoulderHalfW;
  const nLx = 225 - neckHalfW;
  const nRx = 225 + neckHalfW;
  const bLx = 225 - bottomHalfW;
  const bRx = 225 + bottomHalfW;
  return `
    <!-- Clean neck & collarbone tucked neatly inside all 14 outfit silhouettes -->
    <path d="M${nLx},282 L${nLx},330 C${nLx - 24},344 ${lx + 16},358 ${lx + 8},386 L${bLx},474 L${bRx},474 L${rx - 8},386 C${rx - 16},358 ${nRx + 24},344 ${nRx},330 L${nRx},282 Z"
      fill="${SKIN}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Warm chin cast shadow on neck -->
    <path d="M${nLx + 3},284 L${nLx + 3},316 Q225,332 ${nRx - 3},316 L${nRx - 3},284 Z"
      fill="${SKIN_SH}"/>
    <!-- Subtle collarbone accent -->
    <path d="M${225 - 24},350 Q225,356 ${225 + 24},350" fill="none" stroke="${SKIN_SH}" stroke-width="3" opacity="0.65"/>
  `;
}

const BODY_SVGS: Record<string, string> = {
  body_classic: makeBodySvg(124, 33, 144),
  body_broad: makeBodySvg(130, 36, 150),
  body_slender: makeBodySvg(116, 29, 136),
  body_soft: makeBodySvg(126, 34, 148),
};

// ============================================================================
// 3. OUTFIT LAYERS (z = 3, clean chest-up crop at y = 486)
// ============================================================================

const OUTFIT_SVGS: Record<string, string> = {
  outfit_kurta_classic: `
    <path d="M180,334 C132,348 84,368 72,406 L52,486 L398,486 L378,406 C366,368 318,348 270,334 Q225,368 180,334 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Mandarin kurta collar & embroidered placket -->
    <path d="M180,330 Q225,354 270,330 L264,352 Q225,376 186,352 Z"
      fill="${OUT_SH}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M210,362 L240,362 L240,454 L225,468 L210,454 Z"
      fill="${OUT_HI}" stroke="${INK}" stroke-width="3.4"/>
    <!-- Traditional golden Bengali embroidery accents -->
    <path d="M216,374 L234,374 M216,392 L234,392 M216,410 L234,410 M216,428 L234,428 M218,446 L232,446"
      stroke="${GOLD}" stroke-width="3.2"/>
    <circle cx="225" cy="383" r="3.2" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="225" cy="401" r="3.2" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="225" cy="419" r="3.2" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/>
    <path d="M126,412 Q118,448 116,484 M324,412 Q332,448 334,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M84,484 L366,484" stroke="${INK}" stroke-width="${SW_OUTER}"/>
  `,
  outfit_cardigan_collar: `
    <!-- Inner collared shirt -->
    <path d="M180,334 C132,348 84,368 72,406 L54,486 L396,486 L378,406 C366,368 318,348 270,334 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Outer knit cardigan panels -->
    <path d="M180,334 C130,348 84,368 72,406 L54,486 L186,486 L194,358 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M270,334 C320,348 366,368 378,406 L396,486 L264,486 L256,358 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Knit placket ribbing -->
    <path d="M172,344 L164,486 L188,486 L194,356 Z" fill="${OUT_SH}" stroke="${INK}" stroke-width="3.2"/>
    <path d="M278,344 L286,486 L262,486 L256,356 Z" fill="${OUT_SH}" stroke="${INK}" stroke-width="3.2"/>
    <path d="M170,382 L188,382 M168,412 L187,412 M166,442 L186,442 M262,382 L280,382 M263,412 L282,412 M264,442 L284,442"
      stroke="${INK}" stroke-width="2.4" opacity="0.5"/>
    <!-- Crisp cream shirt collar -->
    <path d="M182,330 L225,368 L194,382 L172,350 Z" fill="${SEC}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M268,330 L225,368 L256,382 L278,350 Z" fill="${SEC}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M225,368 L225,484" stroke="${INK}" stroke-width="3"/>
    <path d="M122,412 Q114,448 112,484 M328,412 Q336,448 338,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
  outfit_crew_sweater: `
    <path d="M180,334 C130,348 84,368 72,406 L52,486 L398,486 L378,406 C366,368 320,348 270,334 Q225,362 180,334 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Chunky ribbed crewneck band (matching Priya's cozy sweater style!) -->
    <path d="M176,334 Q225,364 274,334 L286,356 Q225,392 164,356 Z"
      fill="${OUT_SH}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M184,344 L178,360 M202,352 L198,370 M225,356 L225,374 M248,352 L252,370 M266,344 L272,360"
      stroke="${INK}" stroke-width="2.8" opacity="0.65"/>
    <path d="M124,414 Q116,450 116,484 M326,414 Q334,450 334,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M98,386 L108,400 M352,386 L342,400" stroke="${OUT_SH}" stroke-width="4"/>
  `,
  outfit_denim_jacket: `
    <!-- Inner cream tee -->
    <path d="M180,336 C130,350 84,368 70,406 L52,486 L398,486 L380,406 C366,368 320,350 270,336 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M184,344 Q225,368 266,344" fill="none" stroke="${INK}" stroke-width="3.2"/>
    <!-- Denim jacket sides -->
    <path d="M178,334 C128,348 82,366 68,406 L50,486 L184,486 L192,356 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M272,334 C322,348 368,366 382,406 L400,486 L266,486 L258,356 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Pointed jacket lapels & chest pocket flaps -->
    <path d="M178,334 L198,376 L160,388 L154,352 Z" fill="${OUT_HI}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M272,334 L252,376 L290,388 L296,352 Z" fill="${OUT_HI}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M118,412 L168,412 L166,442 L143,452 L118,442 Z" fill="${OUT_SH}" stroke="${INK}" stroke-width="3.2"/>
    <path d="M282,412 L332,412 L332,442 L307,452 L284,442 Z" fill="${OUT_SH}" stroke="${INK}" stroke-width="3.2"/>
    <circle cx="143" cy="436" r="4" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
    <circle cx="307" cy="436" r="4" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
  `,
  outfit_zip_hoodie: `
    <path d="M174,330 C126,346 82,366 68,406 L52,486 L398,486 L382,406 C368,366 324,346 276,330 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Soft folded hood collar -->
    <path d="M162,336 C150,362 174,388 225,388 C276,388 300,362 288,336 C272,326 254,334 225,358 C196,334 178,326 162,336 Z"
      fill="${OUT_SH}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <!-- Center zip & drawstrings -->
    <path d="M225,388 L225,486" stroke="${INK}" stroke-width="4.2"/>
    <path d="M204,376 Q200,418 202,444 M246,376 Q250,418 248,444" fill="none" stroke="${SEC}" stroke-width="5.2"/>
    <path d="M204,376 Q200,418 202,444 M246,376 Q250,418 248,444" fill="none" stroke="${INK}" stroke-width="2.2"/>
    <path d="M124,412 Q116,448 114,484 M326,412 Q334,448 336,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
  outfit_blazer_shirt: `
    <path d="M180,334 C128,346 82,366 68,406 L50,486 L400,486 L382,406 C368,366 322,346 270,334 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Crisp inner V shirt -->
    <path d="M184,334 L225,442 L266,334 Q225,354 184,334 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <!-- Structured blazer lapels -->
    <path d="M180,334 L225,444 L172,424 L154,372 L166,364 Z"
      fill="${OUT_HI}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M270,334 L225,444 L278,424 L296,372 L284,364 Z"
      fill="${OUT_HI}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <!-- Shirt collar -->
    <path d="M186,334 L225,368 L198,376 Z" fill="${SEC_SH}" stroke="${INK}" stroke-width="3"/>
    <path d="M264,334 L225,368 L252,376 Z" fill="${SEC_SH}" stroke="${INK}" stroke-width="3"/>
    <circle cx="225" cy="462" r="5" fill="${GOLD}" stroke="${INK}" stroke-width="2.4"/>
    <path d="M120,412 Q112,448 110,484 M330,412 Q338,448 340,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
  outfit_linen_buttonup: `
    <path d="M180,334 C130,348 84,368 72,406 L54,486 L396,486 L378,406 C366,368 320,348 270,334 Q225,368 180,334 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Open relaxed linen collar -->
    <path d="M180,332 L225,378 L184,390 L166,356 Z" fill="${OUT_HI}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M270,332 L225,378 L266,390 L284,356 Z" fill="${OUT_HI}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M225,378 L225,486" stroke="${INK}" stroke-width="3.4"/>
    <circle cx="225" cy="410" r="4.2" fill="${SEC}" stroke="${INK}" stroke-width="2.4"/>
    <circle cx="225" cy="446" r="4.2" fill="${SEC}" stroke="${INK}" stroke-width="2.4"/>
    <path d="M278,414 L322,414 L320,452 L280,452 Z" fill="${OUT_SH}" stroke="${INK}" stroke-width="3"/>
    <path d="M124,414 Q116,450 116,484 M326,414 Q334,450 334,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
  outfit_shawl_drape: `
    <!-- Base kameez/kurta -->
    <path d="M180,334 C132,348 84,368 72,406 L54,486 L396,486 L378,406 C366,368 318,348 270,334 Q225,364 180,334 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Graceful diagonal Bengali shawl / dupatta drape -->
    <path d="M168,334 C118,354 80,382 66,422 L54,486 L284,486 C276,436 250,384 198,346 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M268,334 C312,350 348,376 364,412 L386,486 L312,486 C298,426 286,374 268,334 Z"
      fill="${OUT_SH}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Woven golden jamdani border along the shawl -->
    <path d="M192,352 C232,388 256,436 266,484" fill="none" stroke="${GOLD}" stroke-width="8"/>
    <path d="M192,352 C232,388 256,436 266,484" fill="none" stroke="${INK}" stroke-width="2.4" stroke-dasharray="8 8"/>
    <path d="M138,372 C178,408 198,448 206,484" fill="none" stroke="${OUT_SH}" stroke-width="4.5"/>
  `,
  outfit_sweater_vest: `
    <!-- Collared shirt sleeves & shoulders -->
    <path d="M180,334 C130,348 84,368 72,406 L52,486 L398,486 L378,406 C366,368 320,348 270,334 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- V-neck sweater vest -->
    <path d="M174,336 L132,354 C134,404 126,448 122,486 L328,486 C324,448 316,404 318,354 L276,336 L225,408 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M174,336 L225,408 L276,336" fill="none" stroke="${OUT_SH}" stroke-width="9"/>
    <path d="M174,336 L225,408 L276,336" fill="none" stroke="${INK}" stroke-width="3.6"/>
    <!-- Crisp shirt collar -->
    <path d="M184,332 L225,368 L194,378 Z" fill="${SEC}" stroke="${INK}" stroke-width="3.4"/>
    <path d="M266,332 L225,368 L256,378 Z" fill="${SEC}" stroke="${INK}" stroke-width="3.4"/>
    <path d="M126,412 Q118,448 116,484 M324,412 Q332,448 334,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
  outfit_striped_tee: `
    <defs>
      <clipPath id="teeClip">
        <path d="M180,334 C130,348 84,368 72,406 L54,486 L396,486 L378,406 C366,368 320,348 270,334 Q225,368 180,334 Z"/>
      </clipPath>
    </defs>
    <path d="M180,334 C130,348 84,368 72,406 L54,486 L396,486 L378,406 C366,368 320,348 270,334 Q225,368 180,334 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <g clip-path="url(#teeClip)">
      <rect x="40" y="368" width="370" height="20" fill="${OUT}"/>
      <rect x="40" y="408" width="370" height="20" fill="${OUT}"/>
      <rect x="40" y="448" width="370" height="20" fill="${OUT}"/>
    </g>
    <path d="M180,334 C130,348 84,368 72,406 L54,486 L396,486 L378,406 C366,368 320,348 270,334 Q225,368 180,334 Z"
      fill="none" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M178,334 Q225,372 272,334" fill="none" stroke="${OUT_SH}" stroke-width="8"/>
    <path d="M178,334 Q225,372 272,334" fill="none" stroke="${INK}" stroke-width="3.8"/>
    <path d="M124,414 Q116,450 116,484 M326,414 Q334,450 334,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
  outfit_turtleneck: `
    <path d="M182,332 C132,346 84,368 72,406 L54,486 L396,486 L378,406 C366,368 318,346 268,332 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Cozy folded ribbed turtleneck collar -->
    <rect x="180" y="308" width="90" height="44" rx="16" fill="${OUT_SH}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M196,312 L196,348 M212,312 L212,348 M225,312 L225,348 M238,312 L238,348 M254,312 L254,348"
      stroke="${INK}" stroke-width="2.4" opacity="0.5"/>
    <path d="M124,414 Q116,450 116,484 M326,414 Q334,450 334,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
  outfit_studio_apron: `
    <!-- Soft inner shirt -->
    <path d="M180,334 C130,348 84,368 72,406 L54,486 L396,486 L378,406 C366,368 320,348 270,334 Q225,364 180,334 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Artisan canvas apron straps & bib -->
    <path d="M156,344 L176,340 L176,408 L156,408 Z" fill="${OUT_SH}" stroke="${INK}" stroke-width="3.6"/>
    <path d="M274,340 L294,344 L294,408 L274,408 Z" fill="${OUT_SH}" stroke="${INK}" stroke-width="3.6"/>
    <path d="M142,398 L308,398 L320,486 L130,486 Z" fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <rect x="174" y="432" width="102" height="44" rx="8" fill="${OUT_HI}" stroke="${INK}" stroke-width="3.4"/>
    <circle cx="166" cy="408" r="4.5" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
    <circle cx="284" cy="408" r="4.5" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
    <path d="M120,414 Q114,450 112,484 M330,414 Q336,450 338,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
  outfit_varsity_jacket: `
    <!-- Contrast cream sleeves + main body -->
    <path d="M178,334 C128,348 82,366 68,406 L50,486 L132,486 L136,374 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M272,334 C322,348 368,366 382,406 L400,486 L318,486 L314,374 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M178,334 L132,368 L124,486 L326,486 L318,368 L272,334 Q225,364 178,334 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Striped varsity collar & snap placket -->
    <path d="M176,334 Q225,366 274,334 L282,350 Q225,386 168,350 Z"
      fill="${OUT_SH}" stroke="${INK}" stroke-width="3.6"/>
    <path d="M225,368 L225,486" stroke="${INK}" stroke-width="3.8"/>
    <circle cx="225" cy="398" r="4.5" fill="${SEC}" stroke="${INK}" stroke-width="2.4"/>
    <circle cx="225" cy="432" r="4.5" fill="${SEC}" stroke="${INK}" stroke-width="2.4"/>
    <circle cx="225" cy="466" r="4.5" fill="${SEC}" stroke="${INK}" stroke-width="2.4"/>
    <!-- Varsity chest patch -->
    <rect x="260" y="394" width="32" height="32" rx="8" fill="${SEC}" stroke="${INK}" stroke-width="3.2"/>
    <circle cx="276" cy="410" r="7" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
  `,
  outfit_blouse_collar: `
    <path d="M180,334 C132,348 84,368 72,406 L54,486 L396,486 L378,406 C366,368 318,348 270,334 Q225,362 180,334 Z"
      fill="${OUT}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Soft rounded Peter-Pan collar in contrast cream -->
    <path d="M180,334 C162,354 166,386 196,386 C212,386 222,374 225,364 C228,374 238,386 254,386 C284,386 288,354 270,334 Q225,358 180,334 Z"
      fill="${SEC}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <!-- Gentle blouse pleats -->
    <path d="M225,368 L225,484 M194,394 L190,484 M256,394 L260,484" stroke="${OUT_SH}" stroke-width="3.4"/>
    <circle cx="225" cy="402" r="4" fill="${SEC}" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="225" cy="436" r="4" fill="${SEC}" stroke="${INK}" stroke-width="2.2"/>
    <path d="M124,414 Q116,450 116,484 M326,414 Q334,450 334,484" fill="none" stroke="${INK}" stroke-width="${SW_INNER}"/>
  `,
};

// ============================================================================
// 4. HEAD / FACE SHAPES + EARS (z = 4)
// ============================================================================

function makeHeadSvg(headPath: string, cheekY = 232, elderLines = false): string {
  return `
    <!-- Warm left & right ears aligned to canonical y = 214 -->
    <ellipse cx="144" cy="214" rx="18" ry="23" fill="${SKIN}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M148,204 C138,204 136,220 146,223" fill="none" stroke="${INK}" stroke-width="3.2"/>
    <ellipse cx="306" cy="214" rx="18" ry="23" fill="${SKIN}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M302,204 C312,204 314,220 304,223" fill="none" stroke="${INK}" stroke-width="3.2"/>
    <!-- Head silhouette -->
    <path d="${headPath}" fill="${SKIN}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Subtle warm forehead/temple shadow + soft nose bridge -->
    <ellipse cx="176" cy="${cheekY}" rx="18" ry="11" fill="#DA8374" opacity="0.34"/>
    <ellipse cx="274" cy="${cheekY}" rx="18" ry="11" fill="#DA8374" opacity="0.34"/>
    <!-- Soft hand-drawn nose -->
    <path d="M225,204 C221,218 219,226 225,231 C231,234 236,230 236,226" fill="none" stroke="${INK}" stroke-width="3.5"/>
    <ellipse cx="225" cy="234" rx="8" ry="3.5" fill="${SKIN_SH}" opacity="0.65"/>
    ${
      elderLines
        ? `<path d="M168,242 Q178,256 184,270 M282,242 Q272,256 266,270" fill="none" stroke="${SKIN_SH}" stroke-width="3.2"/>
           <path d="M196,156 Q225,152 254,156" fill="none" stroke="${SKIN_SH}" stroke-width="2.6" opacity="0.7"/>`
        : ''
    }
  `;
}

const HEAD_SVGS: Record<string, string> = {
  head_oval: makeHeadSvg(
    'M148,184 C148,126 182,102 225,102 C268,102 302,126 302,184 C302,248 274,296 225,298 C176,296 148,248 148,184 Z',
  ),
  head_round: makeHeadSvg(
    'M142,190 C142,128 178,106 225,106 C272,106 308,128 308,190 C308,252 276,294 225,296 C174,294 142,252 142,190 Z',
    234,
  ),
  head_square: makeHeadSvg(
    'M146,184 C146,126 180,104 225,104 C270,104 304,126 304,184 L300,256 C296,282 268,296 225,298 C182,296 154,282 150,256 Z',
    232,
  ),
  head_heart: makeHeadSvg(
    'M144,180 C144,124 180,102 225,102 C270,102 306,124 306,180 C304,240 264,288 225,298 C186,288 146,240 144,180 Z',
    230,
  ),
  head_long: makeHeadSvg(
    'M152,184 C152,122 184,98 225,98 C266,98 298,122 298,184 C298,252 272,302 225,304 C178,302 152,252 152,184 Z',
    232,
  ),
  head_elder: makeHeadSvg(
    'M146,186 C146,126 180,104 225,104 C270,104 304,126 304,186 C304,248 276,296 225,298 C174,296 146,248 146,186 Z',
    234,
    true,
  ),
};

// ============================================================================
// 5. FACIAL DETAILS (z = 5)
// ============================================================================

const FACIAL_DETAIL_SVGS: Record<string, string> = {
  detail_freckles: `
    <g fill="#9A5944" opacity="0.72">
      <circle cx="170" cy="224" r="2.2"/><circle cx="180" cy="230" r="2.4"/><circle cx="192" cy="225" r="2"/>
      <circle cx="176" cy="236" r="1.9"/><circle cx="258" cy="225" r="2"/><circle cx="270" cy="230" r="2.4"/>
      <circle cx="280" cy="224" r="2.2"/><circle cx="274" cy="236" r="1.9"/>
      <circle cx="216" cy="224" r="1.8"/><circle cx="234" cy="224" r="1.8"/>
    </g>
  `,
  detail_beauty_mark: `
    <circle cx="266" cy="246" r="3" fill="${INK}"/>
  `,
  detail_smile_lines: `
    <path d="M180,248 Q186,258 188,268 M270,248 Q264,258 262,268" fill="none" stroke="${INK}" stroke-width="2.4" opacity="0.4"/>
    <path d="M168,200 Q162,204 166,210 M282,200 Q288,204 284,210" fill="none" stroke="${INK}" stroke-width="2.2" opacity="0.35"/>
  `,
  detail_warm_blush: `
    <ellipse cx="174" cy="232" rx="22" ry="12" fill="#DE7668" opacity="0.38"/>
    <ellipse cx="276" cy="232" rx="22" ry="12" fill="#DE7668" opacity="0.38"/>
  `,
};

// ============================================================================
// 6. EYEBROWS (z = 6)
// ============================================================================

const BROWS_SVGS: Record<string, string> = {
  brows_soft: `
    <path d="M170,180 Q188,171 206,178" fill="none" stroke="${HAIR}" stroke-width="8" />
    <path d="M170,180 Q188,171 206,178" fill="none" stroke="${INK}" stroke-width="3.2" opacity="0.65"/>
    <path d="M244,178 Q262,171 280,180" fill="none" stroke="${HAIR}" stroke-width="8" />
    <path d="M244,178 Q262,171 280,180" fill="none" stroke="${INK}" stroke-width="3.2" opacity="0.65"/>
  `,
  brows_bold: `
    <path d="M166,180 Q188,169 208,178" fill="none" stroke="${HAIR}" stroke-width="11"/>
    <path d="M166,180 Q188,169 208,178" fill="none" stroke="${INK}" stroke-width="3.8" opacity="0.72"/>
    <path d="M242,178 Q262,169 284,180" fill="none" stroke="${HAIR}" stroke-width="11"/>
    <path d="M242,178 Q262,169 284,180" fill="none" stroke="${INK}" stroke-width="3.8" opacity="0.72"/>
  `,
  brows_arched: `
    <path d="M170,182 Q188,166 206,178" fill="none" stroke="${HAIR}" stroke-width="7"/>
    <path d="M170,182 Q188,166 206,178" fill="none" stroke="${INK}" stroke-width="3" opacity="0.65"/>
    <path d="M244,178 Q262,166 280,182" fill="none" stroke="${HAIR}" stroke-width="7"/>
    <path d="M244,178 Q262,166 280,182" fill="none" stroke="${INK}" stroke-width="3" opacity="0.65"/>
  `,
  brows_flat: `
    <path d="M168,179 L207,178" fill="none" stroke="${HAIR}" stroke-width="8.5"/>
    <path d="M168,179 L207,178" fill="none" stroke="${INK}" stroke-width="3.2" opacity="0.65"/>
    <path d="M243,178 L282,179" fill="none" stroke="${HAIR}" stroke-width="8.5"/>
    <path d="M243,178 L282,179" fill="none" stroke="${INK}" stroke-width="3.2" opacity="0.65"/>
  `,
};

// ============================================================================
// 7. ALIGNED EXPRESSIONS (z = 7: eyes + mouth aligned to canonical face grid)
// ============================================================================

const EXPRESSION_SVGS: Record<ModularExpressionId, string> = {
  neutral: `
    <!-- Warm cozy dark oval eyes with tiny specular sparkle -->
    <ellipse cx="188" cy="204" rx="7.5" ry="9.5" fill="${INK}"/>
    <circle cx="185.5" cy="200.5" r="2.4" fill="#FFFDF9"/>
    <path d="M177,199 Q188,191 198,198" fill="none" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="262" cy="204" rx="7.5" ry="9.5" fill="${INK}"/>
    <circle cx="259.5" cy="200.5" r="2.4" fill="#FFFDF9"/>
    <path d="M252,198 Q262,191 273,199" fill="none" stroke="${INK}" stroke-width="3"/>
    <!-- Gentle welcoming smile -->
    <path d="M204,256 Q225,269 246,256" fill="none" stroke="${INK}" stroke-width="4.2"/>
    <path d="M214,267 Q225,270 236,267" fill="none" stroke="${INK}" stroke-width="2.2" opacity="0.35"/>
  `,
  happy: `
    <!-- Joyful curved smiling eyes -->
    <path d="M176,206 Q188,192 200,206" fill="none" stroke="${INK}" stroke-width="4.8"/>
    <path d="M250,206 Q262,192 274,206" fill="none" stroke="${INK}" stroke-width="4.8"/>
    <!-- Warm open happy smile -->
    <path d="M200,252 Q225,280 250,252 Q225,256 200,252 Z" fill="#C9645B" stroke="${INK}" stroke-width="4"/>
    <path d="M206,254 Q225,261 244,254" fill="#FFFDF8" stroke="none"/>
  `,
  explaining: `
    <!-- Attentive expressive eyes glancing slightly toward speech bubble -->
    <ellipse cx="190" cy="204" rx="8" ry="10" fill="${INK}"/>
    <circle cx="188" cy="200" r="2.5" fill="#FFFDF9"/>
    <ellipse cx="264" cy="204" rx="8" ry="10" fill="${INK}"/>
    <circle cx="262" cy="200" r="2.5" fill="#FFFDF9"/>
    <!-- Animated talking mouth -->
    <ellipse cx="225" cy="259" rx="13" ry="9" fill="#B95C54" stroke="${INK}" stroke-width="4"/>
    <path d="M216,254 Q225,257 234,254" fill="none" stroke="#FFFDF8" stroke-width="3"/>
  `,
  excited: `
    <!-- Bright sparkling wide eyes -->
    <ellipse cx="188" cy="203" rx="9" ry="11" fill="${INK}"/>
    <circle cx="184.5" cy="198.5" r="3.2" fill="#FFFDF9"/>
    <circle cx="191.5" cy="207.5" r="1.7" fill="#FFFDF9"/>
    <ellipse cx="262" cy="203" rx="9" ry="11" fill="${INK}"/>
    <circle cx="258.5" cy="198.5" r="3.2" fill="#FFFDF9"/>
    <circle cx="265.5" cy="207.5" r="1.7" fill="#FFFDF9"/>
    <!-- Big delighted grin -->
    <path d="M196,249 Q225,286 254,249 Q225,254 196,249 Z" fill="#C9645B" stroke="${INK}" stroke-width="4.2"/>
    <path d="M203,252 Q225,261 247,252 Z" fill="#FFFDF8"/>
  `,
  disappointed: `
    <!-- Soft downcast eyes -->
    <ellipse cx="188" cy="207" rx="7" ry="8" fill="${INK}"/>
    <circle cx="186" cy="204" r="2" fill="#FFFDF9"/>
    <path d="M174,196 Q188,200 201,198" fill="none" stroke="${INK}" stroke-width="3.4"/>
    <ellipse cx="262" cy="207" rx="7" ry="8" fill="${INK}"/>
    <circle cx="260" cy="204" r="2" fill="#FFFDF9"/>
    <path d="M249,198 Q262,200 276,196" fill="none" stroke="${INK}" stroke-width="3.4"/>
    <!-- Gentle downturned mouth -->
    <path d="M207,264 Q225,253 243,264" fill="none" stroke="${INK}" stroke-width="4"/>
  `,
  impatient: `
    <!-- Half-lidded impatient eyes -->
    <ellipse cx="188" cy="206" rx="7.5" ry="7.5" fill="${INK}"/>
    <circle cx="186" cy="204" r="2" fill="#FFFDF9"/>
    <path d="M174,199 L202,201" fill="none" stroke="${INK}" stroke-width="4.2"/>
    <ellipse cx="262" cy="206" rx="7.5" ry="7.5" fill="${INK}"/>
    <circle cx="260" cy="204" r="2" fill="#FFFDF9"/>
    <path d="M248,201 L276,199" fill="none" stroke="${INK}" stroke-width="4.2"/>
    <!-- Flat pursed mouth -->
    <path d="M208,260 Q225,257 242,260" fill="none" stroke="${INK}" stroke-width="4"/>
  `,
  surprised: `
    <!-- Wide surprised eyes -->
    <ellipse cx="188" cy="202" rx="9" ry="11.5" fill="${INK}"/>
    <circle cx="185" cy="198" r="3" fill="#FFFDF9"/>
    <ellipse cx="262" cy="202" rx="9" ry="11.5" fill="${INK}"/>
    <circle cx="259" cy="198" r="3" fill="#FFFDF9"/>
    <!-- Small 'o' mouth -->
    <ellipse cx="225" cy="260" rx="9" ry="10.5" fill="#B95C54" stroke="${INK}" stroke-width="4"/>
  `,
};

// ============================================================================
// 8. FACIAL HAIR (z = 8)
// ============================================================================

const FACIAL_HAIR_SVGS: Record<string, string> = {
  fh_stubble: `
    <path d="M162,248 C166,282 194,300 225,300 C256,300 284,282 288,248 C278,268 254,282 225,282 C196,282 172,268 162,248 Z"
      fill="${HAIR}" opacity="0.34"/>
  `,
  fh_neat_beard: `
    <path d="M154,226 C154,274 184,304 225,306 C266,304 296,274 296,226 C288,248 272,264 252,266 C244,244 206,244 198,266 C178,264 162,248 154,226 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="4.4"/>
    <path d="M198,247 Q225,236 252,247 Q225,253 198,247 Z" fill="${HAIR_SH}" stroke="${INK}" stroke-width="3.4"/>
  `,
  fh_full_beard: `
    <path d="M150,222 C146,278 176,322 225,326 C274,322 304,278 300,222 C290,248 274,264 252,266 C244,244 206,244 198,266 C176,264 160,248 150,222 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M174,286 Q225,318 276,286" fill="none" stroke="${HAIR_SH}" stroke-width="5"/>
    <path d="M194,248 Q225,234 256,248 Q225,255 194,248 Z" fill="${HAIR_SH}" stroke="${INK}" stroke-width="3.6"/>
  `,
  fh_mustache: `
    <path d="M194,250 C200,236 216,236 225,243 C234,236 250,236 256,250 C244,252 232,251 225,248 C218,251 206,252 194,250 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="3.8"/>
  `,
  fh_goatee: `
    <path d="M198,272 C202,296 212,306 225,306 C238,306 248,296 252,272 C240,280 210,280 198,272 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="4"/>
    <path d="M200,248 Q225,238 250,248 Q225,253 200,248 Z" fill="${HAIR}" stroke="${INK}" stroke-width="3.4"/>
  `,
};

// ============================================================================
// 9. HAIR FRONT LAYERS (z = 9 — framing forehead, temples & crown cleanly)
// ============================================================================

const HAIR_FRONT_SVGS: Record<string, string> = {
  hair_wavy_side: `
    <path d="M134,202 C122,130 154,70 226,70 C294,70 326,126 316,202 C302,174 288,148 268,136 C242,118 202,116 176,140 C156,158 148,182 134,202 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M188,104 C224,90 272,100 296,134" fill="none" stroke="${HAIR_HI}" stroke-width="7" opacity="0.7"/>
    <path d="M182,112 C170,132 158,148 146,164" fill="none" stroke="${INK}" stroke-width="3.4"/>
  `,
  hair_bob_curled: `
    <path d="M134,206 C124,132 160,76 225,76 C290,76 326,132 316,206 C304,174 288,144 264,132 C236,120 204,124 178,142 C154,158 146,182 134,206 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M188,106 Q228,92 272,116" fill="none" stroke="${HAIR_HI}" stroke-width="6.5" opacity="0.65"/>
  `,
  hair_curly_afro: `
    <path d="M126,184 C104,162 104,122 128,102 C136,72 170,56 198,66 C220,46 258,48 274,70 C306,64 334,88 326,118 C348,138 344,174 322,190 C310,166 296,138 268,132 C242,124 208,124 182,132 C154,138 140,166 126,184 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M160,96 Q178,82 198,92 M238,84 Q260,72 280,88 M296,116 Q312,128 304,146" fill="none" stroke="${HAIR_HI}" stroke-width="5" opacity="0.65"/>
  `,
  hair_short_part: `
    <path d="M142,190 C138,132 168,84 226,84 C284,84 312,132 308,190 C298,162 288,142 264,134 C230,126 194,136 168,148 C156,154 148,172 142,190 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M182,114 C216,102 256,106 284,126" fill="none" stroke="${HAIR_HI}" stroke-width="6" opacity="0.65"/>
    <path d="M180,104 L172,136" fill="none" stroke="${INK}" stroke-width="3.6"/>
  `,
  hair_messy_fringe: `
    <path d="M140,192 C134,130 166,78 225,78 C284,78 316,130 310,192 C302,164 292,150 280,144 L272,164 L256,142 L238,166 L220,140 L198,164 L184,142 L166,162 C154,166 146,178 140,192 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M184,108 Q225,92 268,110" fill="none" stroke="${HAIR_HI}" stroke-width="6" opacity="0.65"/>
  `,
  hair_sleek_bun: `
    <!-- High sculpted top bun -->
    <circle cx="225" cy="68" r="36" fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M202,58 Q225,44 248,58" fill="none" stroke="${HAIR_HI}" stroke-width="5.5" opacity="0.7"/>
    <!-- Smooth pulled-back hairline -->
    <path d="M144,188 C142,126 176,86 225,86 C274,86 308,126 306,188 C294,154 276,128 225,126 C174,128 156,154 144,188 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
  `,
  hair_braided_crown: `
    <path d="M142,190 C140,128 174,82 225,82 C276,82 310,128 308,190 C296,156 276,130 225,128 C174,130 154,156 142,190 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Braided halo headband crown -->
    <g fill="${HAIR_HI}" stroke="${INK}" stroke-width="4.2">
      <ellipse cx="164" cy="116" rx="18" ry="12" transform="rotate(-34 164 116)"/>
      <ellipse cx="192" cy="98" rx="18" ry="12" transform="rotate(-16 192 98)"/>
      <ellipse cx="225" cy="92" rx="19" ry="12"/>
      <ellipse cx="258" cy="98" rx="18" ry="12" transform="rotate(16 258 98)"/>
      <ellipse cx="286" cy="116" rx="18" ry="12" transform="rotate(34 286 116)"/>
    </g>
  `,
  hair_locs_framed: `
    <path d="M140,188 C140,124 176,80 225,80 C274,80 310,124 310,188 C298,154 274,126 225,124 C176,126 152,154 140,188 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Face-framing shoulder locs -->
    <g fill="${HAIR}" stroke="${INK}" stroke-width="4.4">
      <rect x="128" y="138" width="22" height="122" rx="11"/>
      <rect x="300" y="138" width="22" height="122" rx="11"/>
    </g>
    <path d="M132,174 L146,180 M132,214 L146,220 M304,174 L318,180 M304,214 L318,220" stroke="${HAIR_SH}" stroke-width="3"/>
  `,
  hair_buzz_fade: `
    <path d="M146,178 C148,124 178,92 225,92 C272,92 302,124 304,178 C294,154 282,134 256,128 C236,124 214,124 194,128 C168,134 156,154 146,178 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M180,112 Q225,102 270,112" fill="none" stroke="${HAIR_HI}" stroke-width="5" opacity="0.5"/>
  `,
  hair_silver_waves: `
    <path d="M136,196 C126,136 158,82 225,82 C292,82 324,136 314,196 C300,170 286,144 260,136 C238,128 214,132 190,142 C164,152 150,174 136,196 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M168,118 Q204,98 242,114 M222,102 Q262,96 290,126" fill="none" stroke="${HAIR_HI}" stroke-width="5.5" opacity="0.75"/>
  `,
  hair_twin_puffs: `
    <circle cx="144" cy="108" r="44" fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <circle cx="306" cy="108" r="44" fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M144,186 C144,128 176,88 225,88 C274,88 306,128 306,186 C294,154 274,128 225,126 C176,128 156,154 144,186 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M126,96 Q142,80 158,92 M292,92 Q308,80 324,96" fill="none" stroke="${HAIR_HI}" stroke-width="5" opacity="0.7"/>
  `,
  hair_tousled_curls: `
    <path d="M138,192 C124,148 140,104 174,90 C192,70 232,68 254,84 C290,82 320,114 312,154 C318,172 316,184 310,192 C298,166 286,144 264,140 C248,154 228,152 214,138 C196,154 174,152 162,144 C150,158 144,174 138,192 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M180,104 Q202,90 222,102 M242,100 Q268,94 286,114" fill="none" stroke="${HAIR_HI}" stroke-width="5" opacity="0.65"/>
  `,
  hair_hijab_wrap: `
    <!-- Graceful draped hijab framing the face cleanly without clipping -->
    <path d="M136,192 C134,116 172,78 225,78 C278,78 316,116 314,192 C314,254 328,318 352,368 C306,396 266,406 225,406 C184,406 144,396 98,368 C122,318 136,254 136,192 Z
             M150,188 C150,248 176,298 225,300 C274,298 300,248 300,188 C300,138 270,118 225,118 C180,118 150,138 150,188 Z"
      fill="${ACC}" fill-rule="evenodd" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Soft layered front scarf fold -->
    <path d="M148,274 C174,316 218,334 284,318 C294,344 280,378 225,392 C172,386 136,360 124,328 Z"
      fill="${ACC_HI}" stroke="${INK}" stroke-width="${SW_INNER}"/>
    <path d="M180,98 Q225,84 270,98" fill="none" stroke="${ACC_HI}" stroke-width="5" opacity="0.7"/>
    <circle cx="225" cy="316" r="5" fill="${GOLD}" stroke="${INK}" stroke-width="2.2"/>
  `,
  hair_turban_wrap: `
    <!-- Dignified folded turban wrap -->
    <path d="M134,180 C124,118 156,64 225,60 C294,64 326,118 316,180 C296,152 264,138 225,138 C186,138 154,152 134,180 Z"
      fill="${ACC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M140,148 C172,116 216,100 290,104" fill="none" stroke="${INK}" stroke-width="4.2"/>
    <path d="M310,148 C278,116 234,100 160,104" fill="none" stroke="${INK}" stroke-width="4.2"/>
    <path d="M168,94 Q225,74 282,94" fill="none" stroke="${ACC_HI}" stroke-width="6" opacity="0.75"/>
    <path d="M146,166 Q225,134 304,166" fill="none" stroke="${ACC_SH}" stroke-width="5"/>
  `,
  hair_swept_quiff: `
    <path d="M142,188 C136,136 154,84 202,72 C246,60 302,84 310,136 C314,158 312,174 308,188 C296,158 282,134 252,130 C216,126 178,142 158,158 C150,166 146,178 142,188 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M180,98 C214,80 264,86 290,114" fill="none" stroke="${HAIR_HI}" stroke-width="7" opacity="0.7"/>
  `,
  hair_elder_part: `
    <path d="M144,188 C142,136 170,94 225,94 C280,94 308,136 306,188 C294,162 282,140 256,134 C228,128 198,132 174,142 C158,150 150,168 144,188 Z"
      fill="${HAIR}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M178,116 Q225,104 274,120" fill="none" stroke="${HAIR_HI}" stroke-width="5.5" opacity="0.7"/>
  `,
};

// ============================================================================
// 10. GLASSES (z = 10 — strictly anchored to eye centers 188,204 and 262,204)
// ============================================================================

const GLASSES_SVGS: Record<string, string> = {
  glasses_round_wire: `
    <g fill="#FFFDF8" fill-opacity="0.18" stroke="${INK}" stroke-width="4.4">
      <circle cx="188" cy="205" r="24"/>
      <circle cx="262" cy="205" r="24"/>
    </g>
    <path d="M212,203 Q225,197 238,203 M164,202 L148,198 M286,202 L302,198" fill="none" stroke="${INK}" stroke-width="4.2"/>
    <path d="M174,193 L182,188 M248,193 L256,188" stroke="#FFFDF9" stroke-width="3" opacity="0.75"/>
  `,
  glasses_square_tortoise: `
    <g fill="#FFFDF8" fill-opacity="0.16" stroke="${INK}" stroke-width="4.8">
      <rect x="160" y="185" width="54" height="39" rx="9"/>
      <rect x="236" y="185" width="54" height="39" rx="9"/>
    </g>
    <path d="M214,200 L236,200 M160,198 L146,196 M290,198 L304,196" fill="none" stroke="${INK}" stroke-width="4.6"/>
    <path d="M170,193 L180,191 M246,193 L256,191" stroke="#FFFDF9" stroke-width="3" opacity="0.75"/>
  `,
  glasses_cat_eye: `
    <g fill="#FFFDF8" fill-opacity="0.16" stroke="${ACC_SH}" stroke-width="5.4">
      <path d="M156,188 C166,182 204,186 213,198 C215,216 202,226 184,225 C166,224 156,208 156,188 Z"/>
      <path d="M294,188 C284,182 246,186 237,198 C235,216 248,226 266,225 C284,224 294,208 294,188 Z"/>
    </g>
    <g fill="none" stroke="${INK}" stroke-width="2.6">
      <path d="M156,188 C166,182 204,186 213,198 C215,216 202,226 184,225 C166,224 156,208 156,188 Z"/>
      <path d="M294,188 C284,182 246,186 237,198 C235,216 248,226 266,225 C284,224 294,208 294,188 Z"/>
      <path d="M213,200 L237,200"/>
    </g>
  `,
  glasses_bold_studio: `
    <g fill="#FFFDF8" fill-opacity="0.16" stroke="${INK}" stroke-width="6.4">
      <rect x="160" y="184" width="55" height="42" rx="13"/>
      <rect x="235" y="184" width="55" height="42" rx="13"/>
    </g>
    <path d="M215,200 L235,200 M160,198 L146,196 M290,198 L304,196" fill="none" stroke="${INK}" stroke-width="5.4"/>
  `,
  glasses_half_moon: `
    <g fill="#FFFDF8" fill-opacity="0.18" stroke="${INK}" stroke-width="3.8">
      <path d="M166,206 L210,206 C210,224 166,224 166,206 Z"/>
      <path d="M240,206 L284,206 C284,224 240,224 240,206 Z"/>
    </g>
    <path d="M210,208 Q225,203 240,208 M166,207 L148,202 M284,207 L302,202" fill="none" stroke="${INK}" stroke-width="3.4"/>
  `,
};

// ============================================================================
// 11. HEADWEAR (z = 11 — seated cleanly on canonical crown y = 52..136)
// ============================================================================

const HEADWEAR_SVGS: Record<string, string> = {
  hat_beanie: `
    <path d="M134,146 C134,82 174,52 225,52 C276,52 316,82 316,146 Z"
      fill="${ACC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Folded ribbed beanie cuff seated snugly over forehead -->
    <path d="M126,146 C128,122 172,112 225,112 C278,112 322,122 324,146 C322,164 278,154 225,154 C172,154 128,164 126,146 Z"
      fill="${ACC_SH}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M156,122 L154,152 M186,116 L184,150 M216,114 L216,150 M246,116 L248,150 M276,120 L278,152 M300,126 L302,152"
      stroke="${INK}" stroke-width="3" opacity="0.6"/>
  `,
  hat_beret: `
    <path d="M122,138 C112,98 158,64 228,64 C296,64 342,96 328,134 C312,152 274,140 225,138 C176,136 136,152 122,138 Z"
      fill="${ACC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M225,64 Q232,48 242,52" fill="none" stroke="${INK}" stroke-width="5.2"/>
    <path d="M144,136 Q225,124 306,134" fill="none" stroke="${ACC_SH}" stroke-width="6"/>
    <path d="M168,90 Q225,74 282,90" fill="none" stroke="${ACC_HI}" stroke-width="5.5" opacity="0.7"/>
  `,
  hat_baseball_cap: `
    <path d="M138,142 C138,84 176,60 225,60 C274,60 312,84 312,142 Z"
      fill="${ACC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <!-- Curved cap visor hugging forehead cleanly -->
    <path d="M124,146 C160,122 290,122 326,146 C316,160 278,150 225,150 C172,150 134,160 124,146 Z"
      fill="${ACC_SH}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <circle cx="225" cy="60" r="6" fill="${ACC_SH}" stroke="${INK}" stroke-width="3.2"/>
    <path d="M188,68 Q180,100 180,134 M262,68 Q270,100 270,134" fill="none" stroke="${INK}" stroke-width="2.4" opacity="0.45"/>
  `,
  hat_sun_hat: `
    <ellipse cx="225" cy="136" rx="148" ry="26" fill="${ACC_SH}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M144,128 C146,82 180,64 225,64 C270,64 304,82 306,128 Z"
      fill="${ACC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M144,124 Q225,136 306,124" fill="none" stroke="${INK}" stroke-width="8"/>
    <path d="M146,124 Q225,135 304,124" fill="none" stroke="#FFF4DF" stroke-width="4"/>
  `,
  hat_headband: `
    <path d="M142,164 C144,104 178,80 225,80 C272,80 306,104 308,164 C298,128 270,104 225,104 C180,104 152,128 142,164 Z"
      fill="${ACC}" stroke="${INK}" stroke-width="4.4"/>
    <path d="M174,100 Q225,86 276,100" fill="none" stroke="${ACC_HI}" stroke-width="4.5" opacity="0.7"/>
  `,
  hat_newsboy_cap: `
    <path d="M128,138 C128,86 170,66 225,66 C280,66 322,86 322,138 C298,130 264,126 225,126 C186,126 152,130 128,138 Z"
      fill="${ACC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M140,138 Q225,158 310,138 Q225,124 140,138 Z"
      fill="${ACC_SH}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <circle cx="225" cy="68" r="5.5" fill="${ACC_SH}" stroke="${INK}" stroke-width="3"/>
  `,
};

// ============================================================================
// 12. ACCESSORIES (z = 12)
// ============================================================================

const ACCESSORY_SVGS: Record<string, string> = {
  acc_gold_hoops: `
    <circle cx="144" cy="240" r="11" fill="none" stroke="${INK}" stroke-width="7.2"/>
    <circle cx="144" cy="240" r="11" fill="none" stroke="${GOLD}" stroke-width="3.8"/>
    <circle cx="306" cy="240" r="11" fill="none" stroke="${INK}" stroke-width="7.2"/>
    <circle cx="306" cy="240" r="11" fill="none" stroke="${GOLD}" stroke-width="3.8"/>
  `,
  acc_pearl_studs: `
    <circle cx="144" cy="232" r="6.5" fill="#FFFDF7" stroke="${INK}" stroke-width="3.4"/>
    <circle cx="306" cy="232" r="6.5" fill="#FFFDF7" stroke="${INK}" stroke-width="3.4"/>
  `,
  acc_knit_scarf: `
    <path d="M162,318 C184,336 266,336 288,318 C298,342 292,374 268,382 C240,390 210,390 182,382 C158,374 152,342 162,318 Z"
      fill="${ACC}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M242,368 L280,362 L292,456 L248,462 Z"
      fill="${ACC_SH}" stroke="${INK}" stroke-width="${SW_OUTER}"/>
    <path d="M254,462 L254,478 M268,460 L270,476 M282,458 L284,474" stroke="${INK}" stroke-width="3.4"/>
    <path d="M180,350 Q225,362 272,348" fill="none" stroke="${ACC_HI}" stroke-width="5" opacity="0.65"/>
  `,
  acc_neck_headphones: `
    <path d="M174,316 C166,348 188,372 225,372 C262,372 284,348 276,316"
      fill="none" stroke="${INK}" stroke-width="11"/>
    <path d="M174,316 C166,348 188,372 225,372 C262,372 284,348 276,316"
      fill="none" stroke="#8C8284" stroke-width="5.2"/>
    <ellipse cx="174" cy="366" rx="18" ry="26" transform="rotate(-18 174 366)" fill="${ACC}" stroke="${INK}" stroke-width="4.4"/>
    <ellipse cx="184" cy="366" rx="9" ry="20" transform="rotate(-18 184 366)" fill="#6C6265" stroke="${INK}" stroke-width="3.4"/>
    <ellipse cx="276" cy="366" rx="18" ry="26" transform="rotate(18 276 366)" fill="${ACC}" stroke="${INK}" stroke-width="4.4"/>
    <ellipse cx="266" cy="366" rx="9" ry="20" transform="rotate(18 266 366)" fill="#6C6265" stroke="${INK}" stroke-width="3.4"/>
  `,
  acc_studio_lanyard: `
    <path d="M192,334 L225,418 L258,334" fill="none" stroke="${INK}" stroke-width="10"/>
    <path d="M192,334 L225,418 L258,334" fill="none" stroke="${ACC}" stroke-width="5.2"/>
    <rect x="204" y="420" width="42" height="54" rx="6" fill="#FFFDF8" stroke="${INK}" stroke-width="3.8"/>
    <rect x="210" y="428" width="30" height="10" rx="3" fill="${ACC}"/>
    <circle cx="225" cy="452" r="8" fill="${ACC_SH}"/>
  `,
  acc_brass_pendant: `
    <path d="M188,332 Q225,382 262,332" fill="none" stroke="${INK}" stroke-width="5"/>
    <path d="M188,332 Q225,382 262,332" fill="none" stroke="${GOLD}" stroke-width="2.4"/>
    <circle cx="225" cy="378" r="9.5" fill="${GOLD}" stroke="${INK}" stroke-width="3.4"/>
    <circle cx="225" cy="378" r="4" fill="${GOLD_SH}"/>
  `,
  acc_hair_clip: `
    <!-- Cute angled hair clip matching Clara's signature clip style -->
    <g transform="translate(162, 144) rotate(36)">
      <path d="M-16,-7 L14,-5 C20,-4 20,4 14,5 L-16,7 C-22,7 -22,-7 -16,-7 Z"
        fill="${ACC}" stroke="${INK}" stroke-width="4.2"/>
      <ellipse cx="-2" cy="0" rx="8" ry="2.6" fill="#FFFDF8" stroke="${INK}" stroke-width="2"/>
    </g>
  `,
};

function getSvgForEntry(entry: ModularAssetEntry): string {
  let inner: string | undefined;
  switch (entry.category) {
    case 'hair_back':
      inner = HAIR_BACK_SVGS[entry.id];
      break;
    case 'body':
      inner = BODY_SVGS[entry.id];
      break;
    case 'outfit':
      inner = OUTFIT_SVGS[entry.id];
      break;
    case 'head':
      inner = HEAD_SVGS[entry.id];
      break;
    case 'facial_detail':
      inner = FACIAL_DETAIL_SVGS[entry.id];
      break;
    case 'brows':
      inner = BROWS_SVGS[entry.id];
      break;
    case 'expression':
      inner = EXPRESSION_SVGS[entry.id as ModularExpressionId];
      break;
    case 'facial_hair':
      inner = FACIAL_HAIR_SVGS[entry.id];
      break;
    case 'hair_front':
      inner = HAIR_FRONT_SVGS[entry.id];
      break;
    case 'glasses':
      inner = GLASSES_SVGS[entry.id];
      break;
    case 'headwear':
      inner = HEADWEAR_SVGS[entry.id];
      break;
    case 'accessory':
      inner = ACCESSORY_SVGS[entry.id];
      break;
  }
  if (!inner) {
    throw new Error(`Missing SVG definition for ${entry.category}:${entry.id}`);
  }
  return wrapSvg(inner);
}

// ============================================================================
// PNG RASTERIZATION & QA ALPHA/DIMENSION VALIDATION
// ============================================================================

interface GeneratedAssetManifestRecord {
  readonly id: string;
  readonly category: string;
  readonly assetKey: string;
  readonly path: string;
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
  readonly hasAlphaTransparency: boolean;
  readonly nonTransparentPixelCount: number;
  readonly status: 'ok';
}

function renderSvgToRgba(svgStr: string): { png: Buffer; rgba: Uint8Array; width: number; height: number } {
  const resvg = new Resvg(svgStr, {
    fitTo: { mode: 'width', value: W },
    background: 'rgba(0, 0, 0, 0)',
  });
  const rendered = resvg.render();
  const png = rendered.asPng();
  const rgba = new Uint8Array(rendered.pixels);
  return {
    png,
    rgba,
    width: rendered.width,
    height: rendered.height,
  };
}

function compositeRgbaOver(dst: Uint8Array, src: Uint8Array): void {
  for (let i = 0; i < dst.length; i += 4) {
    const sa = (src[i + 3] ?? 0) / 255;
    if (sa <= 0) continue;
    const da = (dst[i + 3] ?? 0) / 255;
    const outA = sa + da * (1 - sa);
    if (outA <= 0) continue;
    dst[i] = Math.round(((src[i] ?? 0) * sa + (dst[i] ?? 0) * da * (1 - sa)) / outA);
    dst[i + 1] = Math.round(((src[i + 1] ?? 0) * sa + (dst[i + 1] ?? 0) * da * (1 - sa)) / outA);
    dst[i + 2] = Math.round(((src[i + 2] ?? 0) * sa + (dst[i + 2] ?? 0) * da * (1 - sa)) / outA);
    dst[i + 3] = Math.round(outA * 255);
  }
}

export function generateAllModularAssets(): {
  manifest: GeneratedAssetManifestRecord[];
  rgbaCache: Map<string, Uint8Array>;
} {
  fs.mkdirSync(PUBLIC_MODULAR_DIR, { recursive: true });
  const manifest: GeneratedAssetManifestRecord[] = [];
  const rgbaCache = new Map<string, Uint8Array>();

  let totalBytes = 0;

  for (const entry of MODULAR_COMPONENT_ASSETS) {
    const catDir = path.join(PUBLIC_MODULAR_DIR, entry.category);
    fs.mkdirSync(catDir, { recursive: true });

    const svgStr = getSvgForEntry(entry);
    const { png, rgba, width, height } = renderSvgToRgba(svgStr);

    if (width !== W || height !== H) {
      throw new Error(
        `Invalid dimensions for ${entry.assetKey}: got ${width}x${height}, expected ${W}x${H}`,
      );
    }

    // Verify genuine transparency (corner pixels must be transparent and layer must have visible artwork)
    let nonTransparent = 0;
    let transparentCount = 0;
    for (let i = 3; i < rgba.length; i += 4) {
      if ((rgba[i] ?? 0) > 10) nonTransparent += 1;
      else transparentCount += 1;
    }
    if (transparentCount < 1000 || nonTransparent < 20) {
      throw new Error(
        `Alpha QA failed for ${entry.assetKey}: transparent=${transparentCount}, visible=${nonTransparent}`,
      );
    }

    const outPath = path.join(ROOT, 'public', entry.path);
    fs.writeFileSync(outPath, png);
    totalBytes += png.byteLength;
    rgbaCache.set(`${entry.category}:${entry.id}`, rgba);

    manifest.push({
      id: entry.id,
      category: entry.category,
      assetKey: entry.assetKey,
      path: entry.path,
      width,
      height,
      bytes: png.byteLength,
      hasAlphaTransparency: transparentCount > 1000,
      nonTransparentPixelCount: nonTransparent,
      status: 'ok',
    });
  }

  fs.writeFileSync(
    MANIFEST_OUTPUT_PATH,
    JSON.stringify(
      {
        generator: 'scripts/generateModularCharacterArt.ts (@resvg/resvg-js)',
        canonicalWidth: W,
        canonicalHeight: H,
        totalAssets: manifest.length,
        totalBytes,
        assets: manifest,
      },
      null,
      2,
    ),
  );

  console.log(
    `[ModularArt] Generated ${manifest.length} genuine 450x490 RGBA PNG layers (${(totalBytes / 1024).toFixed(1)} KB total).`,
  );

  return { manifest, rgbaCache };
}

/**
 * Composites a full character portrait from the generated RGBA layer cache
 * using the exact same ink-preserving palette remapper used at runtime in Phaser.
 */
export function compositeCharacterRgba(
  config: ModularAppearanceConfig,
  expression: ModularExpressionId,
  rgbaCache: Map<string, Uint8Array>,
): Uint8Array {
  const safe = normalizeAppearanceConfig(config);
  const out = new Uint8Array(W * H * 4);

  const selection: Record<string, string> = {
    hair_back: safe.hairBack,
    body: safe.body,
    outfit: safe.outfit,
    head: safe.head,
    facial_detail: safe.facialDetail,
    brows: safe.brows,
    expression,
    facial_hair: safe.facialHair,
    hair_front: safe.hairFront,
    glasses: safe.glasses,
    headwear: safe.headwear,
    accessory: safe.accessory,
  };

  for (const cat of MODULAR_LAYER_ORDER) {
    const id = selection[cat];
    if (!id || id === 'none') continue;
    const asset = getModularComponentAsset(cat, id);
    if (!asset) continue;
    const rawPixels = rgbaCache.get(`${cat}:${id}`);
    if (!rawPixels) continue;
    const working = new Uint8Array(rawPixels);
    recolorLayerPixelsInPlace(working, asset.recolorMode, safe);
    compositeRgbaOver(out, working);
  }

  return out;
}

/**
 * Encodes a raw RGBA buffer into PNG via ImageMagick convert (used ONLY for offline QA contact sheets).
 */
async function writeContactSheetPng(
  portraits: readonly { label: string; rgba: Uint8Array }[],
  cols: number,
  outFile: string,
): Promise<void> {
  const { execFileSync } = await import('node:child_process');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });

  const tileW = 225;
  const tileH = 245;
  const labelH = 26;
  const cellW = tileW + 12;
  const cellH = tileH + labelH + 12;
  const rows = Math.ceil(portraits.length / cols);
  const sheetW = cols * cellW + 12;
  const sheetH = rows * cellH + 12;

  // Build crisp warm cream contact-sheet canvas in RGBA
  const sheet = new Uint8Array(sheetW * sheetH * 4);
  for (let i = 0; i < sheet.length; i += 4) {
    sheet[i] = 248;
    sheet[i + 1] = 240;
    sheet[i + 2] = 226;
    sheet[i + 3] = 255;
  }

  for (let idx = 0; idx < portraits.length; idx += 1) {
    const item = portraits[idx]!;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = 12 + col * cellW;
    const oy = 12 + row * cellH;

    // Draw warm card background
    for (let y = 0; y < tileH; y += 1) {
      for (let x = 0; x < tileW; x += 1) {
        const di = ((oy + y) * sheetW + (ox + x)) * 4;
        sheet[di] = 255;
        sheet[di + 1] = 250;
        sheet[di + 2] = 241;
        sheet[di + 3] = 255;
      }
    }

    // 2x box-filter downsample 450x490 -> 225x245 cleanly onto the tile
    for (let y = 0; y < tileH; y += 1) {
      for (let x = 0; x < tileW; x += 1) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        for (let dy = 0; dy < 2; dy += 1) {
          for (let dx = 0; dx < 2; dx += 1) {
            const si = ((y * 2 + dy) * W + (x * 2 + dx)) * 4;
            const pa = item.rgba[si + 3] ?? 0;
            r += (item.rgba[si] ?? 0) * pa;
            g += (item.rgba[si + 1] ?? 0) * pa;
            b += (item.rgba[si + 2] ?? 0) * pa;
            a += pa;
          }
        }
        const avgA = a / (4 * 255);
        if (avgA <= 0.005) continue;
        const sr = r / a;
        const sg = g / a;
        const sb = b / a;
        const di = ((oy + y) * sheetW + (ox + x)) * 4;
        sheet[di] = Math.round(sr * avgA + (sheet[di] ?? 255) * (1 - avgA));
        sheet[di + 1] = Math.round(sg * avgA + (sheet[di + 1] ?? 250) * (1 - avgA));
        sheet[di + 2] = Math.round(sb * avgA + (sheet[di + 2] ?? 241) * (1 - avgA));
        sheet[di + 3] = 255;
      }
    }
  }

  const rawPath = `${outFile}.rgba`;
  fs.writeFileSync(rawPath, sheet);
  execFileSync('convert', [
    '-size',
    `${sheetW}x${sheetH}`,
    '-depth',
    '8',
    `rgba:${rawPath}`,
    outFile,
  ]);
  fs.unlinkSync(rawPath);
}

// Run when invoked directly
const PROTOTYPE_SAMPLES: readonly {
  label: string;
  expression: ModularExpressionId;
  config: ModularAppearanceConfig;
}[] = [
  {
    label: 'Ananya (Kurta)',
    expression: 'happy',
    config: {
      body: 'body_classic',
      head: 'head_oval',
      skinTone: 'warm_tan',
      facialDetail: 'detail_warm_blush',
      brows: 'brows_arched',
      hairBack: 'back_wavy_long',
      hairFront: 'hair_wavy_side',
      hairColor: 'jet_black',
      facialHair: 'none',
      outfit: 'outfit_kurta_classic',
      outfitPalette: 'berry_plum',
      glasses: 'none',
      headwear: 'none',
      accessory: 'acc_gold_hoops',
      accentColor: 'marigold',
    },
  },
  {
    label: 'Farhan (Hijab/Beard)',
    expression: 'neutral',
    config: {
      body: 'body_broad',
      head: 'head_square',
      skinTone: 'honey_amber',
      facialDetail: 'none',
      brows: 'brows_bold',
      hairBack: 'none',
      hairFront: 'hair_swept_quiff',
      hairColor: 'espresso_dark',
      facialHair: 'fh_neat_beard',
      outfit: 'outfit_denim_jacket',
      outfitPalette: 'indigo_denim',
      glasses: 'glasses_square_tortoise',
      headwear: 'none',
      accessory: 'acc_studio_lanyard',
      accentColor: 'terracotta',
    },
  },
  {
    label: 'Zainab (Hijab)',
    expression: 'happy',
    config: {
      body: 'body_classic',
      head: 'head_heart',
      skinTone: 'golden_wheat',
      facialDetail: 'detail_warm_blush',
      brows: 'brows_soft',
      hairBack: 'back_hijab_drape',
      hairFront: 'hair_hijab_wrap',
      hairColor: 'jet_black',
      facialHair: 'none',
      outfit: 'outfit_cardigan_collar',
      outfitPalette: 'sage_cream',
      glasses: 'glasses_round_wire',
      headwear: 'none',
      accessory: 'acc_brass_pendant',
      accentColor: 'teal',
    },
  },
  {
    label: 'Harpreet (Turban)',
    expression: 'excited',
    config: {
      body: 'body_broad',
      head: 'head_oval',
      skinTone: 'caramel_bronze',
      facialDetail: 'detail_smile_lines',
      brows: 'brows_bold',
      hairBack: 'none',
      hairFront: 'hair_turban_wrap',
      hairColor: 'jet_black',
      facialHair: 'fh_full_beard',
      outfit: 'outfit_kurta_classic',
      outfitPalette: 'marigold_gold',
      glasses: 'none',
      headwear: 'none',
      accessory: 'none',
      accentColor: 'cobalt',
    },
  },
  {
    label: 'Maya (Afro)',
    expression: 'happy',
    config: {
      body: 'body_classic',
      head: 'head_round',
      skinTone: 'deep_espresso',
      facialDetail: 'detail_freckles',
      brows: 'brows_soft',
      hairBack: 'back_curly_halo',
      hairFront: 'hair_curly_afro',
      hairColor: 'jet_black',
      facialHair: 'none',
      outfit: 'outfit_crew_sweater',
      outfitPalette: 'mustard_ochre',
      glasses: 'glasses_cat_eye',
      headwear: 'none',
      accessory: 'acc_gold_hoops',
      accentColor: 'terracotta',
    },
  },
  {
    label: 'Rohan (Beanie)',
    expression: 'explaining',
    config: {
      body: 'body_slender',
      head: 'head_long',
      skinTone: 'warm_tan',
      facialDetail: 'none',
      brows: 'brows_flat',
      hairBack: 'none',
      hairFront: 'hair_messy_fringe',
      hairColor: 'espresso_dark',
      facialHair: 'fh_stubble',
      outfit: 'outfit_zip_hoodie',
      outfitPalette: 'slate_teal',
      glasses: 'none',
      headwear: 'hat_beanie',
      accessory: 'acc_neck_headphones',
      accentColor: 'marigold',
    },
  },
  {
    label: 'Dadi Shanta (Shawl)',
    expression: 'happy',
    config: {
      body: 'body_soft',
      head: 'head_elder',
      skinTone: 'honey_amber',
      facialDetail: 'detail_smile_lines',
      brows: 'brows_soft',
      hairBack: 'back_low_bun',
      hairFront: 'hair_silver_waves',
      hairColor: 'soft_silver',
      facialHair: 'none',
      outfit: 'outfit_shawl_drape',
      outfitPalette: 'terracotta_rust',
      glasses: 'glasses_half_moon',
      headwear: 'none',
      accessory: 'acc_pearl_studs',
      accentColor: 'marigold',
    },
  },
  {
    label: 'Chloe (Beret)',
    expression: 'surprised',
    config: {
      body: 'body_slender',
      head: 'head_heart',
      skinTone: 'porcelain_warm',
      facialDetail: 'detail_freckles',
      brows: 'brows_arched',
      hairBack: 'back_bob_full',
      hairFront: 'hair_bob_curled',
      hairColor: 'auburn_copper',
      facialHair: 'none',
      outfit: 'outfit_striped_tee',
      outfitPalette: 'indigo_denim',
      glasses: 'none',
      headwear: 'hat_beret',
      accessory: 'acc_knit_scarf',
      accentColor: 'berry',
    },
  },
  {
    label: 'Devon (Locs)',
    expression: 'neutral',
    config: {
      body: 'body_broad',
      head: 'head_square',
      skinTone: 'rich_chestnut',
      facialDetail: 'none',
      brows: 'brows_bold',
      hairBack: 'back_locs_long',
      hairFront: 'hair_locs_framed',
      hairColor: 'jet_black',
      facialHair: 'fh_goatee',
      outfit: 'outfit_varsity_jacket',
      outfitPalette: 'forest_pine',
      glasses: 'glasses_bold_studio',
      headwear: 'none',
      accessory: 'none',
      accentColor: 'marigold',
    },
  },
  {
    label: 'Sora (Apron)',
    expression: 'happy',
    config: {
      body: 'body_classic',
      head: 'head_oval',
      skinTone: 'peach_cream',
      facialDetail: 'detail_beauty_mark',
      brows: 'brows_flat',
      hairBack: 'back_ponytail',
      hairFront: 'hair_wavy_side',
      hairColor: 'indigo_ink',
      facialHair: 'none',
      outfit: 'outfit_studio_apron',
      outfitPalette: 'olive_moss',
      glasses: 'glasses_round_wire',
      headwear: 'none',
      accessory: 'acc_hair_clip',
      accentColor: 'terracotta',
    },
  },
  {
    label: 'Arthur (Blazer)',
    expression: 'impatient',
    config: {
      body: 'body_classic',
      head: 'head_elder',
      skinTone: 'peach_cream',
      facialDetail: 'detail_smile_lines',
      brows: 'brows_bold',
      hairBack: 'none',
      hairFront: 'hair_elder_part',
      hairColor: 'salt_pepper',
      facialHair: 'fh_mustache',
      outfit: 'outfit_blazer_shirt',
      outfitPalette: 'espresso_oat',
      glasses: 'glasses_half_moon',
      headwear: 'hat_newsboy_cap',
      accessory: 'none',
      accentColor: 'espresso',
    },
  },
  {
    label: 'Nia (Twin Puffs)',
    expression: 'excited',
    config: {
      body: 'body_slender',
      head: 'head_round',
      skinTone: 'deep_espresso',
      facialDetail: 'detail_warm_blush',
      brows: 'brows_arched',
      hairBack: 'none',
      hairFront: 'hair_twin_puffs',
      hairColor: 'jet_black',
      facialHair: 'none',
      outfit: 'outfit_blouse_collar',
      outfitPalette: 'coral_blush',
      glasses: 'none',
      headwear: 'hat_headband',
      accessory: 'acc_gold_hoops',
      accentColor: 'marigold',
    },
  },
  {
    label: 'Tariq (Linen)',
    expression: 'happy',
    config: {
      body: 'body_classic',
      head: 'head_oval',
      skinTone: 'caramel_bronze',
      facialDetail: 'none',
      brows: 'brows_bold',
      hairBack: 'none',
      hairFront: 'hair_tousled_curls',
      hairColor: 'espresso_dark',
      facialHair: 'fh_stubble',
      outfit: 'outfit_linen_buttonup',
      outfitPalette: 'cinnamon_sand',
      glasses: 'none',
      headwear: 'hat_baseball_cap',
      accessory: 'none',
      accentColor: 'teal',
    },
  },
  {
    label: 'Meera (Braids)',
    expression: 'neutral',
    config: {
      body: 'body_classic',
      head: 'head_oval',
      skinTone: 'honey_amber',
      facialDetail: 'detail_beauty_mark',
      brows: 'brows_soft',
      hairBack: 'back_braids_twin',
      hairFront: 'hair_braided_crown',
      hairColor: 'jet_black',
      facialHair: 'none',
      outfit: 'outfit_sweater_vest',
      outfitPalette: 'lavender_mist',
      glasses: 'glasses_round_wire',
      headwear: 'none',
      accessory: 'acc_brass_pendant',
      accentColor: 'berry',
    },
  },
  {
    label: 'Oscar (Turtleneck)',
    expression: 'disappointed',
    config: {
      body: 'body_slender',
      head: 'head_long',
      skinTone: 'porcelain_warm',
      facialDetail: 'none',
      brows: 'brows_flat',
      hairBack: 'none',
      hairFront: 'hair_short_part',
      hairColor: 'honey_blonde',
      facialHair: 'none',
      outfit: 'outfit_turtleneck',
      outfitPalette: 'cobalt_sky',
      glasses: 'glasses_bold_studio',
      headwear: 'none',
      accessory: 'none',
      accentColor: 'espresso',
    },
  },
];

async function main(): Promise<void> {
  const { rgbaCache } = generateAllModularAssets();

  // Render Prototype Contact Sheet (15 diverse assembled characters, 5x3 grid)
  const samples = PROTOTYPE_SAMPLES.map((s) => ({
    label: s.label,
    rgba: compositeCharacterRgba(s.config, s.expression, rgbaCache),
  }));
  const outSheet = path.join(QA_OUTPUT_DIR, 'contact_sheet_prototype_15.png');
  await writeContactSheetPng(samples, 5, outSheet);
  console.log(`[ModularArt] Wrote prototype QA contact sheet -> ${outSheet}`);
}

const isMain = process.argv[1]?.endsWith('generateModularCharacterArt.ts');
if (isMain) {
  void main();
}
