import React, { createContext, useContext, useMemo } from 'react';
import ru from './ru.json';
import en from './en.json';
import type { Lang, RegionName, Theme } from '../lib/types';

const DICTS: Record<Lang, any> = { ru, en };

export interface I18nValue {
  lang: Lang;
  theme: Theme;
  exclRu: boolean;
  region: RegionName;
  t: (key: string, params?: Record<string, string | number>) => string;
  tr: (key: string) => any;
  groupName: (name: string) => string;
  countryName: (c: { name_ru: string; name_en: string }) => string;
}

const Ctx = createContext<I18nValue | null>(null);

export function makeT(lang: Lang) {
  const dict = DICTS[lang];
  return (key: string, params?: Record<string, string | number>): string => {
    const parts = key.split('.');
    let cur: any = dict;
    for (const p of parts) cur = cur?.[p];
    if (typeof cur !== 'string') {
      // fallback to English, then to the key itself
      let fb: any = DICTS.en;
      for (const p of parts) fb = fb?.[p];
      cur = typeof fb === 'string' ? fb : key;
    }
    if (!params) return cur;
    return cur.replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => String(params[k] ?? ''));
  };
}

export function I18nProvider({
  lang, theme, exclRu, region, children,
}: {
  lang: Lang; theme: Theme; exclRu: boolean; region: RegionName; children: React.ReactNode;
}) {
  const value = useMemo<I18nValue>(() => {
    const t = makeT(lang);
    const dict = DICTS[lang];
    return {
      lang, theme, exclRu, region, t,
      tr: (key: string) => {
        const parts = key.split('.');
        let cur: any = dict;
        for (const p of parts) cur = cur?.[p];
        return cur;
      },
      groupName: (name: string) => dict.groups?.[name] ?? name,
      countryName: (c) => (lang === 'ru' ? c.name_ru : c.name_en),
    };
  }, [lang, theme, exclRu, region]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n must be used inside I18nProvider');
  return v;
}

export function localize(lang: Lang, ruText?: string, enText?: string): string {
  return (lang === 'ru' ? ruText : enText) || enText || ruText || '';
}
