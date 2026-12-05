import * as THREE from 'three';
import { EYE_COLORS, HAIR_COLORS, SKIN_TONES } from './character';
import { CharacterAppearance } from './types';

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isDataMap = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isDataMap ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a crisp tangent-space normal map via Sobel filtering.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return finalizeTexture(outCanvas, anisotropy, repeatX, repeatY, true);
}

// Deterministic pseudo-random for clean, artifact-free procedural textures
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ProceduralTextureSet {
  arenaFloor: THREE.CanvasTexture;
  rooftopFloor: THREE.CanvasTexture;
  dockFloor: THREE.CanvasTexture;
  desertFloor: THREE.CanvasTexture;
  snowFloor: THREE.CanvasTexture;
  factoryFloor: THREE.CanvasTexture;
  floorNormal: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  wallConcrete: THREE.CanvasTexture;
  wallNormal: THREE.CanvasTexture;
  sandstoneWall: THREE.CanvasTexture;
  sandstoneNormal: THREE.CanvasTexture;
  brickWall: THREE.CanvasTexture;
  brickNormal: THREE.CanvasTexture;
  snowWall: THREE.CanvasTexture;
  steelPlate: THREE.CanvasTexture;
  steelPlateNormal: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  crateNormal: THREE.CanvasTexture;
  containerRed: THREE.CanvasTexture;
  containerBlue: THREE.CanvasTexture;
  containerAmber: THREE.CanvasTexture;
  containerNormal: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  jumpPad: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  bulletHole: THREE.CanvasTexture;
  cloudPuff: THREE.CanvasTexture;
  windowFacade: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  gunMetalNormal: THREE.CanvasTexture;
  gunMetalRoughness: THREE.CanvasTexture;
  carbonGripNormal: THREE.CanvasTexture;
  faces: THREE.CanvasTexture[];
  dispose: () => void;
}

function makeWeatheredTileTexture(
  baseHex: string,
  tileAltHex: string,
  lineHex: string,
  gritDark: string,
  gritLight: string,
  anisotropy: number,
  repeat: number,
  seed: number,
): THREE.CanvasTexture {
  const rand = mulberry32(seed);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle alternating architectural slab tones (Rivals crisp arena tiles)
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      if ((gx + gy) % 2 === 1) {
        ctx.fillStyle = tileAltHex;
        ctx.fillRect(gx * 128, gy * 128, 128, 128);
      }
      // Subtle bevel highlight inside each slab
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx * 128 + 3, gy * 128 + 3, 122, 122);
    }
  }

  // Fine mineral grain & aggregate speckle
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 1 + rand() * 3.2;
    const h = 1 + rand() * 3.2;
    ctx.fillStyle = i % 2 === 0 ? gritLight : gritDark;
    ctx.fillRect(x, y, w, h);
  }

  // Soft weathered wear patches & subtle AO near slab corners
  for (let i = 0; i < 24; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 16 + rand() * 44;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, gritDark);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp beveled expansion joint seams
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 3.5;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Subtle corner drainage/bolt pins on slabs
  ctx.fillStyle = lineHex;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      ctx.beginPath();
      ctx.arc(gx * 128 + 12, gy * 128 + 12, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTexture(c, anisotropy, repeat, repeat);
}

function makeFloorNormalAndRoughness(
  anisotropy: number,
  repeat: number,
): { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const rand = mulberry32(4211);
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 512;
  hCanvas.height = 512;
  const ctx = hCanvas.getContext('2d')!;

  ctx.fillStyle = '#929292';
  ctx.fillRect(0, 0, 512, 512);

  // Micro-surface aggregate noise
  for (let i = 0; i < 6000; i++) {
    const v = 128 + Math.floor((rand() - 0.5) * 44);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * 512, rand() * 512, 1.5 + rand() * 3, 1.5 + rand() * 3);
  }

  // Recessed slab grooves for crisp grazing-angle bevel reflections
  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 5;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Raised slight edge lip beside grooves
  ctx.strokeStyle = '#bcbcbc';
  ctx.lineWidth = 1.5;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      ctx.strokeRect(gx * 128 + 4, gy * 128 + 4, 120, 120);
    }
  }

  // Roughness map: polished concrete centers (glossy sun specular) + matte grooves & scuffed patches
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#a8a8a8';
  rctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 36; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rad = 24 + rand() * 68;
    const g = rctx.createRadialGradient(x, y, 4, x, y, rad);
    const glossy = i % 2 === 0;
    g.addColorStop(0, glossy ? 'rgba(95,95,95,0.65)' : 'rgba(220,220,220,0.55)');
    g.addColorStop(1, 'rgba(168,168,168,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }

  // Grooves are maximally rough (no specular inside seam cracks)
  rctx.strokeStyle = '#f0f0f0';
  rctx.lineWidth = 6;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    rctx.beginPath();
    rctx.moveTo(p, 0);
    rctx.lineTo(p, 512);
    rctx.stroke();
    rctx.beginPath();
    rctx.moveTo(0, p);
    rctx.lineTo(512, p);
    rctx.stroke();
  }

  return {
    normal: heightCanvasToNormalTexture(hCanvas, 2.2, anisotropy, repeat, repeat),
    roughness: finalizeTexture(rCanvas, anisotropy, repeat, repeat, true),
    bump: finalizeTexture(hCanvas, anisotropy, repeat, repeat, true),
  };
}

function makeWallConcretePair(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const rand = mulberry32(9012);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const h = document.createElement('canvas');
  h.width = 512;
  h.height = 512;
  const hctx = h.getContext('2d')!;

  ctx.fillStyle = '#d4dce5';
  ctx.fillRect(0, 0, 512, 512);
  hctx.fillStyle = '#909090';
  hctx.fillRect(0, 0, 512, 512);

  // Subtle architectural formwork streaks & mineral texture
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 2 + rand() * 4;
    const hh = 2 + rand() * 3;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.055)';
    ctx.fillRect(x, y, w, hh);
    const v = 128 + Math.floor((rand() - 0.5) * 38);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect(x, y, w, hh);
  }

  // Ambient occlusion gradient along bottom plinth
  const baseAO = ctx.createLinearGradient(0, 390, 0, 512);
  baseAO.addColorStop(0, 'rgba(30,41,59,0)');
  baseAO.addColorStop(1, 'rgba(30,41,59,0.28)');
  ctx.fillStyle = baseAO;
  ctx.fillRect(0, 390, 512, 122);

  // Darker architectural concrete plinth at base
  ctx.fillStyle = '#9aa8ba';
  ctx.fillRect(0, 428, 512, 84);
  hctx.fillStyle = '#b4b4b4';
  hctx.fillRect(0, 428, 512, 84);

  // Crisp precast architectural panel seams
  ctx.strokeStyle = '#738296';
  ctx.lineWidth = 4;
  hctx.strokeStyle = '#1d1d1d';
  hctx.lineWidth = 6;
  for (let y = 128; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
    hctx.beginPath();
    hctx.moveTo(0, y);
    hctx.lineTo(512, y);
    hctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();
  hctx.beginPath();
  hctx.moveTo(256, 0);
  hctx.lineTo(256, 512);
  hctx.stroke();

  // Recessed architectural tie-rod holes
  for (let x = 28; x < 512; x += 256) {
    for (let y = 32; y < 400; y += 128) {
      for (const ox of [0, 200]) {
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(x + ox, y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(x + ox + 1.5, y + 1.5, 4.5, 0, Math.PI);
        ctx.stroke();

        hctx.fillStyle = '#181818';
        hctx.beginPath();
        hctx.arc(x + ox, y, 6, 0, Math.PI * 2);
        hctx.fill();
      }
    }
  }

  return {
    albedo: finalizeTexture(c, anisotropy, 1, 1),
    normal: heightCanvasToNormalTexture(h, 2.4, anisotropy, 1, 1),
  };
}

function makeSandstonePair(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const rand = mulberry32(3141);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const h = document.createElement('canvas');
  h.width = 512;
  h.height = 512;
  const hctx = h.getContext('2d')!;

  ctx.fillStyle = '#a88358';
  ctx.fillRect(0, 0, 512, 512);
  hctx.fillStyle = '#242424';
  hctx.fillRect(0, 0, 512, 512);

  const rowH = 64;
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * 64;
    for (let col = -1; col < 5; col++) {
      const bx = col * 128 + offset;
      const by = row * rowH;
      const shade = ((row * 7 + col * 13) % 5) * 6 - 12;
      ctx.fillStyle = `rgb(${220 + shade}, ${186 + shade}, ${138 + shade})`;
      ctx.fillRect(bx + 3, by + 3, 122, rowH - 6);
      ctx.strokeStyle = 'rgba(255,244,218,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 5, by + 5, 118, rowH - 10);

      const hv = 175 + ((row * 5 + col * 11) % 30);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(bx + 4, by + 4, 120, rowH - 8);
    }
  }

  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,220,0.08)' : 'rgba(92,58,28,0.07)';
    ctx.fillRect(x, y, 2.5, 2.5);
    const v = 130 + Math.floor((rand() - 0.5) * 52);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect(x, y, 2.5, 2.5);
  }

  return {
    albedo: finalizeTexture(c, anisotropy, 1, 1),
    normal: heightCanvasToNormalTexture(h, 2.8, anisotropy, 1, 1),
  };
}

function makeBrickPair(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const rand = mulberry32(6022);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const h = document.createElement('canvas');
  h.width = 512;
  h.height = 512;
  const hctx = h.getContext('2d')!;

  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 512, 512);
  hctx.fillStyle = '#202020';
  hctx.fillRect(0, 0, 512, 512);

  const rowH = 32;
  for (let row = 0; row < 16; row++) {
    const offset = (row % 2) * 36;
    for (let col = -1; col < 8; col++) {
      const bx = col * 72 + offset;
      const by = row * rowH;
      const v = ((row * 11 + col * 5) % 5) * 8;
      ctx.fillStyle = `rgb(${128 + v}, ${62 + Math.floor(v * 0.45)}, ${50 + Math.floor(v * 0.35)})`;
      ctx.fillRect(bx + 2, by + 2, 68, rowH - 4);
      const hv = 175 + Math.floor(rand() * 35);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(bx + 3, by + 3, 66, rowH - 6);
    }
  }

  const grad = ctx.createLinearGradient(0, 320, 0, 512);
  grad.addColorStop(0, 'rgba(15,23,42,0)');
  grad.addColorStop(1, 'rgba(15,23,42,0.58)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 320, 512, 192);

  return {
    albedo: finalizeTexture(c, anisotropy, 1, 1),
    normal: heightCanvasToNormalTexture(h, 2.8, anisotropy, 1, 1),
  };
}

function makeSteelDiamondPlatePair(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const h = document.createElement('canvas');
  h.width = 256;
  h.height = 256;
  const hctx = h.getContext('2d')!;

  ctx.fillStyle = '#4c596b';
  ctx.fillRect(0, 0, 256, 256);
  hctx.fillStyle = '#606060';
  hctx.fillRect(0, 0, 256, 256);

  // Raised diamond-plate steel treads
  for (let y = 16; y < 256; y += 32) {
    for (let x = 16; x < 256; x += 32) {
      const rot = ((x + y) / 32) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;
      for (const target of [
        { context: ctx, color: '#64748b' },
        { context: hctx, color: '#e6e6e6' },
      ]) {
        target.context.save();
        target.context.translate(x, y);
        target.context.rotate(rot);
        target.context.fillStyle = target.color;
        target.context.fillRect(-10, -2.8, 20, 5.6);
        target.context.restore();
      }
    }
  }

  return {
    albedo: finalizeTexture(c, anisotropy, 3, 3),
    normal: heightCanvasToNormalTexture(h, 3.0, anisotropy, 3, 3),
  };
}

function makeSnowWall(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#d3dde8';
  ctx.fillRect(0, 0, 512, 512);

  // Insulated arctic research cladding panels with recessed bolts
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  for (let y = 0; y < 512; y += 128) {
    ctx.strokeRect(4, y + 4, 504, 120);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(8, y + 8, 496, 12);
  }
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 352, 512, 26);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 378, 512, 6);

  const frost = ctx.createLinearGradient(0, 0, 0, 96);
  frost.addColorStop(0, 'rgba(248,250,252,0.95)');
  frost.addColorStop(1, 'rgba(248,250,252,0)');
  ctx.fillStyle = frost;
  ctx.fillRect(0, 0, 512, 96);

  return finalizeTexture(c, anisotropy, 1, 1);
}

function makeCratePair(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const h = document.createElement('canvas');
  h.width = 256;
  h.height = 256;
  const hctx = h.getContext('2d')!;

  ctx.fillStyle = '#bc834b';
  ctx.fillRect(0, 0, 256, 256);
  hctx.fillStyle = '#909090';
  hctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(68,38,14,0.1)' : 'rgba(255,235,205,0.06)';
    ctx.fillRect(0, y, 256, 1.5);
    hctx.fillStyle = y % 6 === 0 ? '#787878' : '#a4a4a4';
    hctx.fillRect(0, y, 256, 1.5);
  }

  ctx.fillStyle = '#8b5729';
  hctx.fillStyle = '#303030';
  for (let y = 0; y < 256; y += 42) {
    ctx.fillRect(0, y, 256, 4);
    hctx.fillRect(0, y, 256, 4);
  }

  // Raised diagonal brace & perimeter frame
  ctx.strokeStyle = '#925a2a';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(20, 20);
  ctx.lineTo(236, 236);
  ctx.stroke();

  hctx.strokeStyle = '#d4d4d4';
  hctx.lineWidth = 22;
  hctx.beginPath();
  hctx.moveTo(20, 20);
  hctx.lineTo(236, 236);
  hctx.stroke();

  ctx.strokeStyle = '#73441c';
  ctx.lineWidth = 24;
  ctx.strokeRect(12, 12, 232, 232);

  hctx.strokeStyle = '#f0f0f0';
  hctx.lineWidth = 24;
  hctx.strokeRect(12, 12, 232, 232);

  // Dark steel corner brackets & bolts
  ctx.fillStyle = '#1f2937';
  const corners = [
    [0, 0],
    [224, 0],
    [0, 224],
    [224, 224],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillRect(cx, cy, 32, 32);
    hctx.fillStyle = '#ffffff';
    hctx.fillRect(cx + 2, cy + 2, 28, 28);
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(cx + 16, cy + 16, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
  }

  return {
    albedo: finalizeTexture(c, anisotropy, 1, 1),
    normal: heightCanvasToNormalTexture(h, 2.5, anisotropy, 1, 1),
  };
}

function makeContainerTexture(
  baseHex: string,
  ribDark: string,
  ribLight: string,
  stencilCode: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const rand = mulberry32(stencilCode.charCodeAt(0) * 137);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);

  for (let x = 16; x < 496; x += 24) {
    ctx.fillStyle = ribDark;
    ctx.fillRect(x, 18, 9, 220);
    ctx.fillStyle = ribLight;
    ctx.fillRect(x + 9, 18, 5, 220);
  }

  ctx.fillStyle = ribDark;
  ctx.fillRect(0, 0, 512, 20);
  ctx.fillRect(0, 236, 512, 20);
  ctx.fillRect(0, 0, 16, 256);
  ctx.fillRect(496, 0, 16, 256);

  // Subtle vertical rain/rust weathering streaks
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.09)';
    ctx.fillRect(rand() * 512, rand() * 256, 2.5, 10 + rand() * 18);
  }

  // Crisp industrial stencil decal
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '900 22px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(stencilCode, 34, 62);
  ctx.fillRect(34, 72, 92, 4);

  return finalizeTexture(c, anisotropy, 1, 1);
}

function makeContainerNormal(anisotropy: number): THREE.CanvasTexture {
  const h = document.createElement('canvas');
  h.width = 512;
  h.height = 256;
  const ctx = h.getContext('2d')!;

  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, 512, 256);

  // Corrugated steel trapezoidal ribs
  for (let x = 16; x < 496; x += 24) {
    const grad = ctx.createLinearGradient(x, 0, x + 20, 0);
    grad.addColorStop(0, '#404040');
    grad.addColorStop(0.25, '#e8e8e8');
    grad.addColorStop(0.65, '#e8e8e8');
    grad.addColorStop(1, '#404040');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 18, 20, 220);
  }

  // Raised steel frame
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillRect(0, 238, 512, 18);
  ctx.fillRect(0, 0, 16, 256);
  ctx.fillRect(496, 0, 16, 256);

  return heightCanvasToNormalTexture(h, 3.2, anisotropy, 1, 1);
}

function makeGunMetalMaps(anisotropy: number): {
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  carbonNormal: THREE.CanvasTexture;
} {
  const rand = mulberry32(7711);
  // Brushed anodized gunmetal (horizontal micro-machining grooves)
  const h = document.createElement('canvas');
  h.width = 256;
  h.height = 256;
  const hctx = h.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 256, 256);

  const r = document.createElement('canvas');
  r.width = 256;
  r.height = 256;
  const rctx = r.getContext('2d')!;
  rctx.fillStyle = '#555555';
  rctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const v = 112 + Math.floor(rand() * 34);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect(0, y, 256, 1);

    const rv = 62 + Math.floor(rand() * 48);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y, 256, 1);
  }
  // Subtle micro edge-scratches
  for (let i = 0; i < 65; i++) {
    const sx = rand() * 256;
    const sy = rand() * 256;
    const len = 10 + rand() * 44;
    rctx.fillStyle = 'rgba(25,25,25,0.45)';
    rctx.fillRect(sx, sy, len, 1);
  }

  // Stippled carbon-fiber / tactical polymer weave normal map
  const ch = document.createElement('canvas');
  ch.width = 128;
  ch.height = 128;
  const chctx = ch.getContext('2d')!;
  chctx.fillStyle = '#404040';
  chctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      chctx.fillStyle = diag ? '#d8d8d8' : '#969696';
      chctx.fillRect(x + 1, y + 1, 6, 6);
    }
  }

  return {
    normal: heightCanvasToNormalTexture(h, 1.4, anisotropy, 2, 2),
    roughness: finalizeTexture(r, anisotropy, 2, 2, true),
    carbonNormal: heightCanvasToNormalTexture(ch, 2.2, anisotropy, 4, 4),
  };
}

function makeWaterNormal(anisotropy: number): THREE.CanvasTexture {
  const h = document.createElement('canvas');
  h.width = 256;
  h.height = 256;
  const ctx = h.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const wave =
        Math.sin(u * 4 + v * 2) * 0.35 +
        Math.cos(u * 3 - v * 5) * 0.3 +
        Math.sin(u * 7 + v * 6) * 0.2 +
        Math.cos(u * 9 - v * 3) * 0.15;
      const val = Math.round((wave * 0.5 + 0.5) * 255);
      const idx = (y * 256 + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return heightCanvasToNormalTexture(h, 1.8, anisotropy, 28, 28);
}

function makeWindowFacadeTexture(anisotropy: number): THREE.CanvasTexture {
  const rand = mulberry32(8831);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 512);

  for (let row = 8; row < 500; row += 24) {
    for (let col = 10; col < 246; col += 28) {
      const lit = rand();
      ctx.fillStyle =
        lit > 0.78
          ? '#fef08a'
          : lit > 0.45
            ? '#7dd3fc'
            : '#1e293b';
      ctx.fillRect(col, row, 18, 14);
    }
  }

  return finalizeTexture(c, anisotropy, 1, 2);
}

function makeCloudPuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  const puffs: [number, number, number, number][] = [
    [76, 72, 46, 0.82],
    [126, 54, 54, 0.92],
    [176, 70, 44, 0.8],
    [104, 82, 38, 0.72],
    [152, 82, 38, 0.72],
  ];
  for (const [x, y, r, alpha] of puffs) {
    const grad = ctx.createRadialGradient(x, y - r * 0.22, r * 0.1, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(0.55, `rgba(241,245,249,${alpha * 0.65})`);
    grad.addColorStop(1, 'rgba(226,232,240,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHazardTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#0f172a';
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i - 224, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeTexture(c, anisotropy, 2, 1);
}

function makeJumpPadTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 118);
  grad.addColorStop(0, '#e0f2fe');
  grad.addColorStop(0.28, '#38bdf8');
  grad.addColorStop(0.65, '#0284c7');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#f0f9ff';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 88, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 48, 0, Math.PI * 2);
  ctx.stroke();

  // Turbine spokes
  ctx.strokeStyle = 'rgba(15,23,42,0.5)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 26, 128 + Math.sin(a) * 26);
    ctx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
    ctx.stroke();
  }

  return finalizeTexture(c, anisotropy, 1, 1);
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(9,13,22,0.78)');
  grad.addColorStop(0.55, 'rgba(15,23,42,0.34)');
  grad.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBulletHoleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 26);
  grad.addColorStop(0, 'rgba(8,10,14,0.98)');
  grad.addColorStop(0.35, 'rgba(28,32,42,0.85)');
  grad.addColorStop(0.68, 'rgba(71,85,105,0.3)');
  grad.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(15,23,42,0.72)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(32 + Math.cos(a) * 6, 32 + Math.sin(a) * 6);
    ctx.lineTo(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCharacterFaceTexture(
  skinHex: string,
  eyeHex: string,
  browHex: string,
  expression: 'focused' | 'smirk' | 'scar' | 'fierce',
  anisotropy: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  const cheekGlow = ctx.createRadialGradient(128, 136, 20, 128, 136, 132);
  cheekGlow.addColorStop(0, 'rgba(255,255,255,0.14)');
  cheekGlow.addColorStop(0.72, 'rgba(120,62,36,0.06)');
  cheekGlow.addColorStop(1, 'rgba(72,36,18,0.32)');
  ctx.fillStyle = cheekGlow;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(217,119,102,0.18)';
  ctx.beginPath();
  ctx.ellipse(66, 152, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(190, 152, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  if (expression === 'focused' || expression === 'fierce') {
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    ctx.fillRect(48, 140, 44, 10);
    ctx.fillRect(164, 140, 44, 10);
  }

  const drawEye = (cx: number, cy: number) => {
    ctx.fillStyle = 'rgba(42,24,14,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 3, 25, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = eyeHex;
    ctx.beginPath();
    ctx.arc(cx, cy + 1, 10.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(cx, cy + 1, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 3.5, cy - 3, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 3.5, cy + 3, 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1, 22, 12, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  };

  drawEye(82, 118);
  drawEye(174, 118);

  ctx.strokeStyle = browHex;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  const browTilt = expression === 'fierce' ? 11 : expression === 'smirk' ? 4 : 7;
  ctx.beginPath();
  ctx.moveTo(52, 96 - browTilt * 0.4);
  ctx.lineTo(106, 94 + browTilt);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(204, 96 - browTilt * 0.4);
  ctx.lineTo(150, 94 + browTilt);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(110,64,38,0.44)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 122);
  ctx.lineTo(124, 152);
  ctx.lineTo(135, 154);
  ctx.stroke();

  if (expression === 'scar') {
    ctx.strokeStyle = 'rgba(153,67,67,0.72)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(166, 136);
    ctx.lineTo(192, 170);
    ctx.stroke();
  }

  ctx.strokeStyle = '#4a2518';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (expression === 'smirk') {
    ctx.moveTo(98, 186);
    ctx.quadraticCurveTo(130, 194, 162, 178);
  } else if (expression === 'fierce') {
    ctx.moveTo(96, 190);
    ctx.quadraticCurveTo(128, 182, 160, 190);
  } else {
    ctx.moveTo(100, 187);
    ctx.quadraticCurveTo(128, 193, 156, 185);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,230,210,0.38)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(114, 196);
  ctx.lineTo(142, 196);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCustomFaceTexture(
  appearance: CharacterAppearance,
  anisotropy = 4,
): THREE.CanvasTexture {
  const skin = SKIN_TONES[appearance.skinTone] ?? SKIN_TONES.peach;
  const eye = EYE_COLORS[appearance.eyeColor] ?? EYE_COLORS.blue;
  const hair = HAIR_COLORS[appearance.hairColor] ?? HAIR_COLORS.dark;
  return makeCharacterFaceTexture(
    skin.hex,
    eye.hex,
    hair.hex,
    appearance.expression,
    anisotropy,
  );
}

/**
 * Generates a rich atmospheric sky dome texture with Rayleigh horizon glow,
 * subtle high-altitude cirrus bands, and warm sunlight scattering.
 */
export function createSkyTexture(
  topHex: string,
  horizonHex: string,
  sunHex = '#fff7ed',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.38, horizonHex);
  grad.addColorStop(0.51, sunHex);
  grad.addColorStop(0.62, horizonHex);
  grad.addColorStop(1, '#475569');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle wispy high-altitude cirrus cloud streaks
  const rand = mulberry32(2026);
  for (let i = 0; i < 36; i++) {
    const cx = rand() * 512;
    const cy = 90 + rand() * 140;
    const rx = 38 + rand() * 90;
    const ry = 4 + rand() * 11;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255,255,255,0.18)');
    cg.addColorStop(0.6, 'rgba(255,255,255,0.06)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(anisotropy: number): ProceduralTextureSet {
  const arenaFloor = makeWeatheredTileTexture(
    '#dce3ec',
    '#cfd8e3',
    'rgba(71,85,105,0.34)',
    'rgba(15,23,42,0.05)',
    'rgba(255,255,255,0.06)',
    anisotropy,
    14,
    101,
  );
  const rooftopFloor = makeWeatheredTileTexture(
    '#c7d0dc',
    '#bac5d3',
    'rgba(51,65,85,0.4)',
    'rgba(15,23,42,0.07)',
    'rgba(255,255,255,0.05)',
    anisotropy,
    14,
    202,
  );
  const dockFloor = makeWeatheredTileTexture(
    '#b1bcc8',
    '#a3b0be',
    'rgba(30,41,59,0.44)',
    'rgba(15,23,42,0.08)',
    'rgba(255,255,255,0.045)',
    anisotropy,
    14,
    303,
  );
  const desertFloor = makeWeatheredTileTexture(
    '#e3c99c',
    '#d9bc8c',
    'rgba(146,104,58,0.35)',
    'rgba(120,76,34,0.075)',
    'rgba(255,248,225,0.09)',
    anisotropy,
    14,
    404,
  );
  const snowFloor = makeWeatheredTileTexture(
    '#edf4fb',
    '#e1ecf7',
    'rgba(148,163,184,0.28)',
    'rgba(100,116,139,0.06)',
    'rgba(255,255,255,0.18)',
    anisotropy,
    14,
    505,
  );
  const factoryFloor = makeWeatheredTileTexture(
    '#5e6d82',
    '#526074',
    'rgba(15,23,42,0.5)',
    'rgba(15,23,42,0.13)',
    'rgba(226,232,240,0.06)',
    anisotropy,
    14,
    606,
  );

  const floorMaps = makeFloorNormalAndRoughness(anisotropy, 14);
  const wallPair = makeWallConcretePair(anisotropy);
  const sandstonePair = makeSandstonePair(anisotropy);
  const brickPair = makeBrickPair(anisotropy);
  const steelPair = makeSteelDiamondPlatePair(anisotropy);
  const snowWall = makeSnowWall(anisotropy);
  const cratePair = makeCratePair(anisotropy);
  const containerRed = makeContainerTexture('#c92a2a', '#8c1d1d', '#e84141', 'RIV-01', anisotropy);
  const containerBlue = makeContainerTexture('#1d4ed8', '#1e3a8a', '#3b82f6', 'SR-04', anisotropy);
  const containerAmber = makeContainerTexture('#d97706', '#92400e', '#f59e0b', 'APEX-9', anisotropy);
  const containerNormal = makeContainerNormal(anisotropy);
  const hazardStripe = makeHazardTexture(anisotropy);
  const jumpPad = makeJumpPadTexture(anisotropy);
  const contactShadow = makeContactShadowTexture();
  const bulletHole = makeBulletHoleTexture();
  const cloudPuff = makeCloudPuffTexture();
  const windowFacade = makeWindowFacadeTexture(anisotropy);
  const waterNormal = makeWaterNormal(anisotropy);
  const gunMaps = makeGunMetalMaps(anisotropy);

  const faces = [
    makeCharacterFaceTexture('#f2c29b', '#2563eb', '#2b1d14', 'smirk', anisotropy),
    makeCharacterFaceTexture('#e0a97e', '#15803d', '#1c1510', 'focused', anisotropy),
    makeCharacterFaceTexture('#f5ccb0', '#b45309', '#3b2416', 'scar', anisotropy),
    makeCharacterFaceTexture('#c68b59', '#0f172a', '#140f0c', 'fierce', anisotropy),
  ];

  const allTex = [
    arenaFloor,
    rooftopFloor,
    dockFloor,
    desertFloor,
    snowFloor,
    factoryFloor,
    floorMaps.normal,
    floorMaps.roughness,
    floorMaps.bump,
    wallPair.albedo,
    wallPair.normal,
    sandstonePair.albedo,
    sandstonePair.normal,
    brickPair.albedo,
    brickPair.normal,
    steelPair.albedo,
    steelPair.normal,
    snowWall,
    cratePair.albedo,
    cratePair.normal,
    containerRed,
    containerBlue,
    containerAmber,
    containerNormal,
    hazardStripe,
    jumpPad,
    contactShadow,
    bulletHole,
    cloudPuff,
    windowFacade,
    waterNormal,
    gunMaps.normal,
    gunMaps.roughness,
    gunMaps.carbonNormal,
    ...faces,
  ];

  return {
    arenaFloor,
    rooftopFloor,
    dockFloor,
    desertFloor,
    snowFloor,
    factoryFloor,
    floorNormal: floorMaps.normal,
    floorRoughness: floorMaps.roughness,
    wallConcrete: wallPair.albedo,
    wallNormal: wallPair.normal,
    sandstoneWall: sandstonePair.albedo,
    sandstoneNormal: sandstonePair.normal,
    brickWall: brickPair.albedo,
    brickNormal: brickPair.normal,
    snowWall,
    steelPlate: steelPair.albedo,
    steelPlateNormal: steelPair.normal,
    concreteBump: floorMaps.bump,
    crateWood: cratePair.albedo,
    crateNormal: cratePair.normal,
    containerRed,
    containerBlue,
    containerAmber,
    containerNormal,
    hazardStripe,
    jumpPad,
    contactShadow,
    bulletHole,
    cloudPuff,
    windowFacade,
    waterNormal,
    gunMetalNormal: gunMaps.normal,
    gunMetalRoughness: gunMaps.roughness,
    carbonGripNormal: gunMaps.carbonNormal,
    faces,
    dispose: () => {
      allTex.forEach((t) => t.dispose());
    },
  };
}
