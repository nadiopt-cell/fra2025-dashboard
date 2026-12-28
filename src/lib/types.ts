export type Lang = 'ru' | 'en';
export type Theme = 'light' | 'dark';
export type RegionName =
  | 'World'
  | 'Africa'
  | 'Asia'
  | 'Europe'
  | 'North and Central America'
  | 'Oceania'
  | 'South America';

export interface Coverage {
  countries: number;
  share_of_forest_pct: number | null;
  ref_year: number | string;
  source_table?: string;
  page?: number;
  note?: string;
}

export interface Country {
  iso3: string;
  iso2: string;
  name_en: string;
  name_ru: string;
  region: RegionName;
  subregion: string;
  deskStudy: boolean;
  area: number[];
  landArea2025: number | null;
  forestPctLand: number | null;
  netChange: Record<string, number | null>;
  netChangeTotal: number | null;
  growingStock2025: number | null;
  growingStockPerHa2025: number | null;
  protectedArea2025: number | null;
  protectedPct2025: number | null;
  primaryArea2025: number | null;
  primaryPct2025: number | null;
  plantedArea2025: number | null;
  naturallyRegeneratingArea2025: number | null;
  [key: string]: any;
}

export type JSONValue = any;
