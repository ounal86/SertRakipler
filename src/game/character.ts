import {
  CharacterAppearance,
  EyeColorId,
  FaceExpressionId,
  HairColorId,
  HeadgearId,
  OutfitColorId,
  SkinToneId,
  VisorGlowId,
} from './types';

export const SKIN_TONES: Record<
  SkinToneId,
  { label: string; hex: string; shadeHex: string; num: number }
> = {
  light: { label: 'Açık', hex: '#f5ccb0', shadeHex: '#d8a381', num: 0xf5ccb0 },
  peach: { label: 'Buğday', hex: '#f2c29b', shadeHex: '#d6996b', num: 0xf2c29b },
  tan: { label: 'Bronz', hex: '#e0a97e', shadeHex: '#c08558', num: 0xe0a97e },
  bronze: { label: 'Esmer', hex: '#c68b59', shadeHex: '#9f683c', num: 0xc68b59 },
  deep: { label: 'Koyu', hex: '#8d5524', shadeHex: '#6b3e17', num: 0x8d5524 },
};

export const EYE_COLORS: Record<EyeColorId, { label: string; hex: string }> = {
  blue: { label: 'Mavi', hex: '#2563eb' },
  emerald: { label: 'Yeşil', hex: '#15803d' },
  amber: { label: 'Kehribar', hex: '#b45309' },
  crimson: { label: 'Kızıl', hex: '#dc2626' },
  obsidian: { label: 'Siyah', hex: '#0f172a' },
};

export const HAIR_COLORS: Record<HairColorId, { label: string; hex: string; num: number }> = {
  dark: { label: 'Siyah', hex: '#181513', num: 0x181513 },
  brown: { label: 'Kahve', hex: '#4a2c18', num: 0x4a2c18 },
  blonde: { label: 'Sarı', hex: '#d4a13e', num: 0xd4a13e },
  silver: { label: 'Gümüş', hex: '#cbd5e1', num: 0xcbd5e1 },
  red: { label: 'Kızıl', hex: '#9f2b22', num: 0x9f2b22 },
};

export const FACE_EXPRESSIONS: Record<FaceExpressionId, { label: string }> = {
  smirk: { label: 'Sırıtış' },
  focused: { label: 'Odaklı' },
  scar: { label: 'Yaralı' },
  fierce: { label: 'Sert' },
};

export const HEADGEAR_OPTIONS: Record<HeadgearId, { label: string }> = {
  helmet: { label: 'Taktik Kask' },
  visor: { label: 'Siber Vizör' },
  beret: { label: 'Komando Bere' },
  bandana: { label: 'Bandana' },
  crown: { label: 'Şampiyon Tacı' },
};

export const OUTFIT_COLORS: Record<
  OutfitColorId,
  { label: string; hex: string; num: number | null }
> = {
  team: { label: 'Takım', hex: '#38bdf8', num: null },
  cobalt: { label: 'Kobalt', hex: '#2563eb', num: 0x2563eb },
  crimson: { label: 'Kızıl', hex: '#dc2626', num: 0xdc2626 },
  emerald: { label: 'Zümrüt', hex: '#059669', num: 0x059669 },
  gold: { label: 'Altın', hex: '#d97706', num: 0xd97706 },
  violet: { label: 'Mor', hex: '#7c3aed', num: 0x7c3aed },
  shadow: { label: 'Karbon', hex: '#334155', num: 0x334155 },
};

export const VISOR_GLOWS: Record<VisorGlowId, { label: string; hex: string; num: number }> = {
  cyan: { label: 'Buz', hex: '#38bdf8', num: 0x38bdf8 },
  orange: { label: 'Ateş', hex: '#fb923c', num: 0xfb923c },
  emerald: { label: 'Neon', hex: '#34d399', num: 0x34d399 },
  magenta: { label: 'Plazma', hex: '#e879f9', num: 0xe879f9 },
  gold: { label: 'Altın', hex: '#facc15', num: 0xfacc15 },
};

export const SKIN_TONE_LIST: SkinToneId[] = ['light', 'peach', 'tan', 'bronze', 'deep'];
export const EYE_COLOR_LIST: EyeColorId[] = ['blue', 'emerald', 'amber', 'crimson', 'obsidian'];
export const HAIR_COLOR_LIST: HairColorId[] = ['dark', 'brown', 'blonde', 'silver', 'red'];
export const EXPRESSION_LIST: FaceExpressionId[] = ['smirk', 'focused', 'scar', 'fierce'];
export const HEADGEAR_LIST: HeadgearId[] = ['helmet', 'visor', 'beret', 'bandana', 'crown'];
export const OUTFIT_COLOR_LIST: OutfitColorId[] = [
  'team',
  'cobalt',
  'crimson',
  'emerald',
  'gold',
  'violet',
  'shadow',
];
export const VISOR_GLOW_LIST: VisorGlowId[] = ['cyan', 'orange', 'emerald', 'magenta', 'gold'];

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  skinTone: 'peach',
  expression: 'smirk',
  eyeColor: 'blue',
  hairColor: 'dark',
  headgear: 'helmet',
  outfitColor: 'team',
  visorGlow: 'cyan',
};

const APPEARANCE_STORAGE_KEY = 'sert_rakipler_appearance_v1';

export function sanitizeAppearance(raw: unknown): CharacterAppearance {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CHARACTER_APPEARANCE };
  }
  const obj = raw as Record<string, unknown>;
  return {
    skinTone:
      typeof obj.skinTone === 'string' && obj.skinTone in SKIN_TONES
        ? (obj.skinTone as SkinToneId)
        : DEFAULT_CHARACTER_APPEARANCE.skinTone,
    expression:
      typeof obj.expression === 'string' && obj.expression in FACE_EXPRESSIONS
        ? (obj.expression as FaceExpressionId)
        : DEFAULT_CHARACTER_APPEARANCE.expression,
    eyeColor:
      typeof obj.eyeColor === 'string' && obj.eyeColor in EYE_COLORS
        ? (obj.eyeColor as EyeColorId)
        : DEFAULT_CHARACTER_APPEARANCE.eyeColor,
    hairColor:
      typeof obj.hairColor === 'string' && obj.hairColor in HAIR_COLORS
        ? (obj.hairColor as HairColorId)
        : DEFAULT_CHARACTER_APPEARANCE.hairColor,
    headgear:
      typeof obj.headgear === 'string' && obj.headgear in HEADGEAR_OPTIONS
        ? (obj.headgear as HeadgearId)
        : DEFAULT_CHARACTER_APPEARANCE.headgear,
    outfitColor:
      typeof obj.outfitColor === 'string' && obj.outfitColor in OUTFIT_COLORS
        ? (obj.outfitColor as OutfitColorId)
        : DEFAULT_CHARACTER_APPEARANCE.outfitColor,
    visorGlow:
      typeof obj.visorGlow === 'string' && obj.visorGlow in VISOR_GLOWS
        ? (obj.visorGlow as VisorGlowId)
        : DEFAULT_CHARACTER_APPEARANCE.visorGlow,
  };
}

export function loadCharacterAppearance(): CharacterAppearance {
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHARACTER_APPEARANCE };
    return sanitizeAppearance(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CHARACTER_APPEARANCE };
  }
}

export function saveCharacterAppearance(app: CharacterAppearance): void {
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(app));
  } catch {
    // ignore storage errors
  }
}

export function randomizeCharacterAppearance(): CharacterAppearance {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    skinTone: pick(SKIN_TONE_LIST),
    expression: pick(EXPRESSION_LIST),
    eyeColor: pick(EYE_COLOR_LIST),
    hairColor: pick(HAIR_COLOR_LIST),
    headgear: pick(HEADGEAR_LIST),
    outfitColor: pick(OUTFIT_COLOR_LIST),
    visorGlow: pick(VISOR_GLOW_LIST),
  };
}

const BOT_PRESETS: CharacterAppearance[] = [
  {
    skinTone: 'peach',
    expression: 'smirk',
    eyeColor: 'blue',
    hairColor: 'dark',
    headgear: 'helmet',
    outfitColor: 'team',
    visorGlow: 'cyan',
  },
  {
    skinTone: 'tan',
    expression: 'focused',
    eyeColor: 'emerald',
    hairColor: 'brown',
    headgear: 'visor',
    outfitColor: 'team',
    visorGlow: 'emerald',
  },
  {
    skinTone: 'light',
    expression: 'scar',
    eyeColor: 'amber',
    hairColor: 'silver',
    headgear: 'beret',
    outfitColor: 'team',
    visorGlow: 'orange',
  },
  {
    skinTone: 'bronze',
    expression: 'fierce',
    eyeColor: 'obsidian',
    hairColor: 'dark',
    headgear: 'bandana',
    outfitColor: 'team',
    visorGlow: 'gold',
  },
];

export function getPresetAppearanceByIndex(index: number): CharacterAppearance {
  return { ...BOT_PRESETS[Math.abs(index) % BOT_PRESETS.length] };
}
