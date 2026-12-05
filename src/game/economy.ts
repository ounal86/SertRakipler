import { VICTORY_DANCES } from './dances';
import { EconomyState, SkinId, VictoryDanceId, WeaponId, WeaponSkinDef } from './types';

const STORAGE_KEY = 'rivals_arena_economy_v1';

export const WEAPON_PRICES: Record<WeaponId, number> = {
  ar: 0,
  burst: 0,
  revolver: 0,
  deagle: 0,
  katana: 0,
  grenade: 0,
  flashbang: 250,
  uzi: 300,
  dual_pistols: 340,
  medkit: 350,
  shotgun: 450,
  axe: 500,
  scythe: 600,
  minigun: 680,
  sniper: 750,
  railgun: 850,
};

export const WEAPON_SKINS: Record<SkinId, WeaponSkinDef> = {
  default: {
    id: 'default',
    name: 'Klasik Çelik',
    price: 0,
    swatchHex: '#64748b',
    accentHex: 0x38bdf8,
    metalness: 0.35,
    roughness: 0.24,
  },
  crimson: {
    id: 'crimson',
    name: 'Kızıl Karbon',
    price: 400,
    swatchHex: '#e11d48',
    accentHex: 0xe11d48,
    metalness: 0.55,
    roughness: 0.2,
  },
  emerald: {
    id: 'emerald',
    name: 'Zümrüt Neon',
    price: 450,
    swatchHex: '#10b981',
    accentHex: 0x10b981,
    metalness: 0.48,
    roughness: 0.18,
  },
  gold: {
    id: 'gold',
    name: 'Altın Kaplama',
    price: 550,
    swatchHex: '#f59e0b',
    accentHex: 0xfbbf24,
    metalness: 0.92,
    roughness: 0.15,
  },
  arctic: {
    id: 'arctic',
    name: 'Buzul Krom',
    price: 650,
    swatchHex: '#38bdf8',
    accentHex: 0x7dd3fc,
    metalness: 0.94,
    roughness: 0.12,
  },
};

export const SKIN_LIST: SkinId[] = ['default', 'crimson', 'emerald', 'gold', 'arctic'];

export const DEFAULT_ECONOMY: EconomyState = {
  credits: 450,
  unlockedWeapons: ['ar', 'burst', 'revolver', 'deagle', 'katana', 'grenade'],
  unlockedSkins: ['default'],
  equippedSkin: 'default',
  unlockedDances: ['salute'],
  equippedDance: 'salute',
};

export function loadEconomy(): EconomyState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ECONOMY };
    const parsed = JSON.parse(raw) as Partial<EconomyState>;
    const unlockedWeapons = Array.isArray(parsed.unlockedWeapons)
      ? Array.from(new Set([...DEFAULT_ECONOMY.unlockedWeapons, ...parsed.unlockedWeapons]))
      : [...DEFAULT_ECONOMY.unlockedWeapons];
    const unlockedSkins = Array.isArray(parsed.unlockedSkins)
      ? Array.from(new Set([...DEFAULT_ECONOMY.unlockedSkins, ...parsed.unlockedSkins]))
      : [...DEFAULT_ECONOMY.unlockedSkins];
    const equippedSkin =
      parsed.equippedSkin && unlockedSkins.includes(parsed.equippedSkin)
        ? parsed.equippedSkin
        : 'default';
    const unlockedDances = Array.isArray(parsed.unlockedDances)
      ? Array.from(
          new Set([
            ...DEFAULT_ECONOMY.unlockedDances,
            ...parsed.unlockedDances.filter((d) => d in VICTORY_DANCES),
          ]),
        )
      : [...DEFAULT_ECONOMY.unlockedDances];
    const equippedDance =
      parsed.equippedDance && unlockedDances.includes(parsed.equippedDance)
        ? parsed.equippedDance
        : 'salute';
    return {
      credits:
        typeof parsed.credits === 'number' && Number.isFinite(parsed.credits)
          ? Math.max(0, Math.floor(parsed.credits))
          : DEFAULT_ECONOMY.credits,
      unlockedWeapons: unlockedWeapons as WeaponId[],
      unlockedSkins: unlockedSkins as SkinId[],
      equippedSkin: equippedSkin as SkinId,
      unlockedDances: unlockedDances as VictoryDanceId[],
      equippedDance: equippedDance as VictoryDanceId,
    };
  } catch {
    return { ...DEFAULT_ECONOMY };
  }
}

export function saveEconomy(state: EconomyState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable in private mode
  }
}

export function isWeaponUnlocked(state: EconomyState, id: WeaponId): boolean {
  return WEAPON_PRICES[id] === 0 || state.unlockedWeapons.includes(id);
}

export function purchaseWeapon(state: EconomyState, id: WeaponId): EconomyState | null {
  if (isWeaponUnlocked(state, id)) return state;
  const price = WEAPON_PRICES[id];
  if (state.credits < price) return null;
  const next: EconomyState = {
    ...state,
    credits: state.credits - price,
    unlockedWeapons: [...state.unlockedWeapons, id],
  };
  saveEconomy(next);
  return next;
}

export function purchaseOrEquipSkin(state: EconomyState, skinId: SkinId): EconomyState | null {
  if (state.unlockedSkins.includes(skinId)) {
    const next: EconomyState = { ...state, equippedSkin: skinId };
    saveEconomy(next);
    return next;
  }
  const price = WEAPON_SKINS[skinId].price;
  if (state.credits < price) return null;
  const next: EconomyState = {
    ...state,
    credits: state.credits - price,
    unlockedSkins: [...state.unlockedSkins, skinId],
    equippedSkin: skinId,
  };
  saveEconomy(next);
  return next;
}

export function purchaseOrEquipDance(
  state: EconomyState,
  danceId: VictoryDanceId,
): EconomyState | null {
  if (state.unlockedDances.includes(danceId)) {
    const next: EconomyState = { ...state, equippedDance: danceId };
    saveEconomy(next);
    return next;
  }
  const price = VICTORY_DANCES[danceId].price;
  if (state.credits < price) return null;
  const next: EconomyState = {
    ...state,
    credits: state.credits - price,
    unlockedDances: [...state.unlockedDances, danceId],
    equippedDance: danceId,
  };
  saveEconomy(next);
  return next;
}

export function addCredits(state: EconomyState, amount: number): EconomyState {
  if (amount <= 0) return state;
  const next: EconomyState = {
    ...state,
    credits: state.credits + Math.floor(amount),
  };
  saveEconomy(next);
  return next;
}

export const REWARDS = {
  headshot: 25,
  parry: 40,
  roundWinSolo: 120,
  roundWinOnline: 160,
  roundLoss: 45,
  matchWinSolo: 300,
  matchWinOnline: 420,
} as const;
