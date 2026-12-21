import * as THREE from 'three';

/**
 * Procedural painterly utility textures for the Maple Row Hybrid 2.5D/3D Renderer:
 * - Footprint-matched soft watercolor contact + directional shadow decals
 *   (round table, square table, chair, bench, plant, counter prop)
 * - Perimeter floor/wall ambient occlusion strips
 * - Restrained storefront daylight shafts & warm pendant/sconce glow halos
 * - Crisp real-typography Bengali café signage & chalkboard menu (ZERO garbled AI text!)
 */

export type ShadowFootprintKind =
  | 'table_round'
  | 'table_square'
  | 'chair'
  | 'bench'
  | 'plant'
  | 'counter_prop';

export interface ProceduralTextureBundle {
  readonly shadowDecals: Readonly<Record<ShadowFootprintKind, THREE.CanvasTexture>>;
  readonly aoStrip: THREE.CanvasTexture;
  readonly sunShaft: THREE.CanvasTexture;
  readonly lampGlow: THREE.CanvasTexture;
  readonly sconceGlow: THREE.CanvasTexture;
  readonly chalkboardMenu: THREE.CanvasTexture;
  readonly cafeNamePlaque: THREE.CanvasTexture;
  dispose(): void;
}

function makeFootprintShadowCanvas(kind: ShadowFootprintKind): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const drawSoftEllipse = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    innerAlpha: number,
    midAlpha: number,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, `rgba(42, 24, 18, ${innerAlpha})`);
    g.addColorStop(0.58, `rgba(46, 28, 20, ${midAlpha})`);
    g.addColorStop(1, 'rgba(46, 28, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (kind === 'table_round') {
    // Directional cast penumbra angling down-right from storefront bays
    drawSoftEllipse(size * 0.56, size * 0.56, size * 0.42, size * 0.3, 0.34, 0.14);
    // Tight pedestal & tabletop under-occlusion
    drawSoftEllipse(size * 0.48, size * 0.49, size * 0.28, size * 0.2, 0.54, 0.22);
  } else if (kind === 'table_square') {
    // Soft rounded-rectangle cast shadow + 4 subtle leg contact anchors
    drawSoftEllipse(size * 0.56, size * 0.56, size * 0.43, size * 0.31, 0.32, 0.14);
    drawSoftEllipse(size * 0.48, size * 0.49, size * 0.34, size * 0.24, 0.42, 0.18);
    // 4 subtle leg contact points
    const legOffsets: readonly [number, number][] = [
      [0.3, 0.38],
      [0.66, 0.38],
      [0.32, 0.6],
      [0.68, 0.6],
    ];
    for (const [lx, ly] of legOffsets) {
      drawSoftEllipse(size * lx, size * ly, size * 0.09, size * 0.065, 0.46, 0.18);
    }
  } else if (kind === 'chair') {
    // Compact directional chair cast shadow + tight 4-leg footprint
    drawSoftEllipse(size * 0.55, size * 0.55, size * 0.36, size * 0.26, 0.3, 0.12);
    drawSoftEllipse(size * 0.48, size * 0.49, size * 0.24, size * 0.17, 0.48, 0.2);
  } else if (kind === 'bench') {
    // Elongated horizontal banquette shadow
    drawSoftEllipse(size * 0.53, size * 0.55, size * 0.46, size * 0.22, 0.36, 0.16);
    drawSoftEllipse(size * 0.49, size * 0.48, size * 0.41, size * 0.16, 0.56, 0.24);
  } else if (kind === 'plant') {
    // Dense pot contact shadow + soft dappled foliage penumbra
    drawSoftEllipse(size * 0.56, size * 0.55, size * 0.44, size * 0.32, 0.28, 0.12);
    drawSoftEllipse(size * 0.47, size * 0.5, size * 0.22, size * 0.16, 0.62, 0.26);
  } else {
    // Counter prop: tight, crisp contact occlusion directly beneath base
    drawSoftEllipse(size * 0.5, size * 0.5, size * 0.42, size * 0.24, 0.54, 0.24);
  }

  return canvas;
}

/** Soft directional perimeter ambient occlusion gradient for floor-wall & wainscoting seams. */
function makeAoStripCanvas(): HTMLCanvasElement {
  const w = 64;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(42, 24, 15, 0.46)');
  grad.addColorStop(0.32, 'rgba(42, 24, 15, 0.18)');
  grad.addColorStop(1, 'rgba(42, 24, 15, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

/** Restrained soft daylight floor shaft falling from a storefront window bay. */
function makeSunShaftCanvas(): HTMLCanvasElement {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255, 244, 214, 0.38)');
  grad.addColorStop(0.42, 'rgba(255, 236, 196, 0.2)');
  grad.addColorStop(0.8, 'rgba(255, 226, 176, 0.06)');
  grad.addColorStop(1, 'rgba(255, 222, 168, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(w * 0.1, 0);
  ctx.lineTo(w * 0.9, 0);
  ctx.lineTo(w * 0.98, h);
  ctx.lineTo(w * 0.02, h);
  ctx.closePath();
  ctx.fill();

  ctx.globalCompositeOperation = 'destination-in';
  const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0, 'rgba(0,0,0,0)');
  sideGrad.addColorStop(0.16, 'rgba(0,0,0,1)');
  sideGrad.addColorStop(0.84, 'rgba(0,0,0,1)');
  sideGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  return canvas;
}

function makeLampGlowCanvas(warmCore = 'rgba(255, 226, 158, 0.56)'): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.38,
    4,
    size * 0.5,
    size * 0.5,
    size * 0.48,
  );
  grad.addColorStop(0, warmCore);
  grad.addColorStop(0.45, 'rgba(255, 196, 110, 0.2)');
  grad.addColorStop(1, 'rgba(255, 180, 88, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/**
 * Hand-crafted oak-framed chalkboard specials board with crisp real Canvas typography
 * (zero garbled AI text!) showcasing Good Fuchka's authentic Bengali street-food menu.
 */
function makeChalkboardMenuCanvas(): HTMLCanvasElement {
  const w = 512;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Outer warm oak frame
  const frameGrad = ctx.createLinearGradient(0, 0, w, h);
  frameGrad.addColorStop(0, '#9E6B40');
  frameGrad.addColorStop(0.5, '#7E4F2C');
  frameGrad.addColorStop(1, '#5D371D');
  ctx.fillStyle = frameGrad;
  ctx.fillRect(0, 0, w, h);

  // Sepia ink outer outline & miter corners
  ctx.strokeStyle = '#382012';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Inner slate chalkboard field with subtle dusty chalk clouds
  const pad = 34;
  ctx.fillStyle = '#2A302C';
  ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

  const dustGrad = ctx.createRadialGradient(w * 0.48, h * 0.44, 24, w * 0.5, h * 0.5, 290);
  dustGrad.addColorStop(0, 'rgba(225, 232, 224, 0.08)');
  dustGrad.addColorStop(1, 'rgba(18, 22, 19, 0.22)');
  ctx.fillStyle = dustGrad;
  ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

  // Inner bevel shadow
  ctx.strokeStyle = '#1B201D';
  ctx.lineWidth = 6;
  ctx.strokeRect(pad + 2, pad + 2, w - pad * 2 - 4, h - pad * 2 - 4);

  // Chalk decorative corner flourishes & inner rule
  ctx.strokeStyle = 'rgba(244, 234, 210, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad + 16, pad + 16, w - (pad + 16) * 2, h - (pad + 16) * 2);

  // Header typography
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F7D28B';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText("TODAY'S SPECIALS", w / 2, 108);

  // Decorative marigold divider
  ctx.strokeStyle = 'rgba(247, 210, 139, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(96, 128);
  ctx.lineTo(w - 96, 128);
  ctx.stroke();

  // Menu items (authentic Bengali fuchka shop classics)
  const items: readonly [string, string, string][] = [
    ['Classic Fuchka', 'Crispy puris & tangy tok', '৳60'],
    ['Doi Fuchka', 'Sweet yogurt & sev', '৳85'],
    ['Chotpoti Bowl', 'Spiced chickpeas & egg', '৳75'],
    ['Naga Jhal Special', 'Extra fiery chili kick', '৳70'],
    ['Masala Chai', 'Cardamom ginger brew', '৳40'],
  ];

  let y = 186;
  for (const [name, sub, price] of items) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F5EFE2';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText(name, 78, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4C97E';
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText(price, w - 78, y);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(229, 224, 210, 0.78)';
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillText(sub, 78, y + 25);

    y += 78;
  }

  // Footer note
  ctx.textAlign = 'center';
  ctx.fillStyle = '#B8D4B2';
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText('Freshly Pressed Tamarind Tok Daily', w / 2, h - 66);

  return canvas;
}

/**
 * Hand-painted warm walnut & cream wooden café transom plaque ("GOOD FUCHKA • MAPLE ROW")
 * mounted cleanly on the upper back header beam.
 */
function makeCafeNamePlaqueCanvas(): HTMLCanvasElement {
  const w = 1024;
  const h = 200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm dark walnut plaque body with subtle bevel
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#5E3922');
  grad.addColorStop(0.5, '#4A2B18');
  grad.addColorStop(1, '#3A2012');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Brass pinstripe inlay border
  ctx.strokeStyle = '#D9AA5C';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // Outer sepia ink trim
  ctx.strokeStyle = '#24130A';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Corner brass rosettes
  ctx.fillStyle = '#E0B466';
  const rosettes: readonly [number, number][] = [
    [34, 34],
    [w - 34, 34],
    [34, h - 34],
    [w - 34, h - 34],
  ];
  for (const [cx, cy] of rosettes) {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp hand-painted serif lettering
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F9ECD4';
  ctx.font = '700 66px Georgia, serif';
  ctx.fillText('GOOD FUCHKA', w / 2, 102);

  ctx.fillStyle = '#E5BE78';
  ctx.font = '600 26px Georgia, serif';
  ctx.fillText('•   MAPLE ROW  •  EST. DHAKA STYLE   •', w / 2, 152);

  return canvas;
}

export function createProceduralTextureBundle(
  maxAnisotropy: number,
): ProceduralTextureBundle {
  const wrapColor = (canvas: HTMLCanvasElement): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  };

  const shadowDecals: Record<ShadowFootprintKind, THREE.CanvasTexture> = {
    table_round: wrapColor(makeFootprintShadowCanvas('table_round')),
    table_square: wrapColor(makeFootprintShadowCanvas('table_square')),
    chair: wrapColor(makeFootprintShadowCanvas('chair')),
    bench: wrapColor(makeFootprintShadowCanvas('bench')),
    plant: wrapColor(makeFootprintShadowCanvas('plant')),
    counter_prop: wrapColor(makeFootprintShadowCanvas('counter_prop')),
  };

  const aoStrip = wrapColor(makeAoStripCanvas());
  const sunShaft = wrapColor(makeSunShaftCanvas());
  const lampGlow = wrapColor(makeLampGlowCanvas('rgba(255, 224, 152, 0.56)'));
  const sconceGlow = wrapColor(makeLampGlowCanvas('rgba(255, 206, 128, 0.54)'));
  const chalkboardMenu = wrapColor(makeChalkboardMenuCanvas());
  const cafeNamePlaque = wrapColor(makeCafeNamePlaqueCanvas());

  const all = [
    ...Object.values(shadowDecals),
    aoStrip,
    sunShaft,
    lampGlow,
    sconceGlow,
    chalkboardMenu,
    cafeNamePlaque,
  ];

  return {
    shadowDecals,
    aoStrip,
    sunShaft,
    lampGlow,
    sconceGlow,
    chalkboardMenu,
    cafeNamePlaque,
    dispose() {
      for (const tex of all) tex.dispose();
    },
  };
}
