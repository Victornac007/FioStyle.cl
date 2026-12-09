import { STORE_THEME_IDS, type StoreThemeId } from '../types/store';

export type ColorMode = 'light' | 'dark';

export interface StoreThemePaletteMeta {
  id: StoreThemeId;
  name: string;
  tagline: string;
  description: string;
  lightSwatches: {
    background: string;
    surface: string;
    primary: string;
    accent: string;
    text: string;
  };
  darkSwatches: {
    background: string;
    surface: string;
    primary: string;
    accent: string;
    text: string;
  };
}

export const DEFAULT_STORE_THEME: StoreThemeId = 'fiostyle-espresso';

export const STORE_THEMES: readonly StoreThemePaletteMeta[] = [
  {
    id: 'fiostyle-espresso',
    name: 'FioStyle Original',
    tagline: 'Marfil cálido & Café espresso',
    description:
      'Paleta inspirada en el monograma oficial de FioStyle.cl con crema suave, avena cálida y acentos en bronce espresso.',
    lightSwatches: {
      background: '#FAF6F0',
      surface: '#F2EAE0',
      primary: '#472A00',
      accent: '#6E4B1F',
      text: '#2A1B0E',
    },
    darkSwatches: {
      background: '#171310',
      surface: '#251F1A',
      primary: '#DEC4A1',
      accent: '#C7A474',
      text: '#F4EDE4',
    },
  },
  {
    id: 'compras-premium',
    name: 'Compras Premium',
    tagline: 'Arena editorial, grafito & dorado champaña',
    description:
      'Estética de boutique de lujo con fondo crema arena, contraste en carbón profundo y detalles en dorado champaña.',
    lightSwatches: {
      background: '#FAF7F2',
      surface: '#E9E1D3',
      primary: '#2A2A2A',
      accent: '#C2A878',
      text: '#0F0F0F',
    },
    darkSwatches: {
      background: '#161616',
      surface: '#242424',
      primary: '#E8E8E8',
      accent: '#BFA980',
      text: '#EEEEEE',
    },
  },
  {
    id: 'moda-rosa',
    name: 'Moda Rosa Empolvado',
    tagline: 'Blanco rosado, tinta ciruela & rosa empolvado',
    description:
      'Dirección femenina y contemporánea con papel rosado sutil, superficies en pétalo empolvado y tipografía en carbón ciruela.',
    lightSwatches: {
      background: '#FFFAF9',
      surface: '#F6E3E0',
      primary: '#1E1A1D',
      accent: '#E8A5A0',
      text: '#141113',
    },
    darkSwatches: {
      background: '#161616',
      surface: '#242424',
      primary: '#ECE6EA',
      accent: '#E1A8A4',
      text: '#EFEEEF',
    },
  },
  {
    id: 'azul-marino',
    name: 'Azul Marino & Champaña',
    tagline: 'Azul marino profundo, champaña dorado & blanco marfil',
    description:
      'Paleta editorial de alto contraste con fondo azul marino real, botones en dorado champaña y tipografía luminosa en blanco frío.',
    lightSwatches: {
      background: '#102354',
      surface: '#172D66',
      primary: '#D6B686',
      accent: '#E2C598',
      text: '#F5F7FC',
    },
    darkSwatches: {
      background: '#0A1636',
      surface: '#11224E',
      primary: '#DEC092',
      accent: '#E6CCA0',
      text: '#F5F7FC',
    },
  },
];

export function isValidStoreThemeId(value: unknown): value is StoreThemeId {
  return typeof value === 'string' && (STORE_THEME_IDS as readonly string[]).includes(value);
}

export function resolveStoreTheme(value?: string | null): StoreThemeId {
  if (isValidStoreThemeId(value)) {
    return value;
  }
  return DEFAULT_STORE_THEME;
}

export function isValidColorMode(value: unknown): value is ColorMode {
  return value === 'light' || value === 'dark';
}

export function resolveInitialColorMode(
  storedValue: unknown,
  prefersDark: boolean,
): ColorMode {
  if (isValidColorMode(storedValue)) {
    return storedValue;
  }
  return prefersDark ? 'dark' : 'light';
}

