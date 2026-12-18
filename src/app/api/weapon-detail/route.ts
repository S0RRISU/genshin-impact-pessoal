import { NextRequest, NextResponse } from 'next/server';

export interface WeaponDetailResponse {
  id: string;
  name: string;
  rarity: number;
  type: string;
  description: string;
  passiveName: string;
  passiveR1: string;
  passiveR5: string;
  refinements?: string[];
  baseAtkMin?: number;
  subStatLabel?: string;
}

const weaponCache = new Map<string, WeaponDetailResponse>();

function cleanDesc(raw: unknown): string {
  return String(raw || '')
    .replace(/<color=[^>]+>/gi, '')
    .replace(/<\/color>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const WEAPON_TYPE_PT: Record<string, string> = {
  WEAPON_SWORD_ONE_HAND: 'Espada',
  WEAPON_CLAYMORE: 'Espadão',
  WEAPON_POLE: 'Lança',
  WEAPON_BOW: 'Arco',
  WEAPON_CATALYST: 'Catalisador'
};

const PROP_PT: Record<string, string> = {
  FIGHT_PROP_ATTACK_PERCENT: 'ATQ%',
  FIGHT_PROP_HP_PERCENT: 'Vida%',
  FIGHT_PROP_DEFENSE_PERCENT: 'DEF%',
  FIGHT_PROP_CRITICAL: 'Taxa CRIT',
  FIGHT_PROP_CRITICAL_HURT: 'Dano CRIT',
  FIGHT_PROP_CHARGE_EFFICIENCY: 'Recarga de Energia',
  FIGHT_PROP_ELEMENT_MASTERY: 'Proficiência Elemental',
  FIGHT_PROP_PHYSICAL_ADD_HURT: 'Bônus de Dano Físico'
};

export async function GET(request: NextRequest) {
  const id = (request.nextUrl.searchParams.get('id') || '').trim();
  const name = (request.nextUrl.searchParams.get('name') || '').trim();
  if (!id && !name) {
    return NextResponse.json({ error: 'Informe id ou name.' }, { status: 400 });
  }

  const key = `${id}:${name.toLowerCase()}`;
  if (weaponCache.has(key)) {
    return NextResponse.json(weaponCache.get(key), {
      headers: { 'Cache-Control': 'public, max-age=21600' }
    });
  }

  // 1. Tenta Yatta.moe PT (e fallback EN) pelo ID oficial da arma
  if (id && /^\d+$/.test(id)) {
    for (const lang of ['pt', 'en'] as const) {
      try {
        const res = await fetch(`https://gi.yatta.moe/api/v2/${lang}/weapon/${id}`, {
          headers: { 'User-Agent': 'TeyvatNexus/3.0' },
          next: { revalidate: 21600 }
        });
        if (!res.ok) continue;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const json = (await res.json()) as { data?: any };
        const d = json?.data;
        if (!d) continue;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const affixObj: any = d.affix ? Object.values(d.affix)[0] : null;
        const upgrades = affixObj?.upgrade || {};
        const refinements = ['0', '1', '2', '3', '4']
          .map((k) => cleanDesc(upgrades[k] || ''))
          .filter(Boolean);
        const passiveR1 = refinements[0] || '';
        const passiveR5 = refinements[4] || '';

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const props: any[] = Array.isArray(d.upgrade?.prop) ? d.upgrade.prop : [];
        const baseAtkProp = props.find((p) => p.propType === 'FIGHT_PROP_BASE_ATTACK');
        const subProp = props.find((p) => p.propType && p.propType !== 'FIGHT_PROP_BASE_ATTACK');

        const payload: WeaponDetailResponse = {
          id,
          name: cleanDesc(d.name) || name,
          rarity: Number(d.rank || 5),
          type: WEAPON_TYPE_PT[String(d.type || '')] || 'Arma',
          description: cleanDesc(d.description),
          passiveName: cleanDesc(affixObj?.name) || '',
          passiveR1,
          passiveR5: passiveR5 && passiveR5 !== passiveR1 ? passiveR5 : '',
          refinements,
          baseAtkMin: baseAtkProp?.initValue ? Math.round(Number(baseAtkProp.initValue)) : undefined,
          subStatLabel: subProp?.propType ? PROP_PT[String(subProp.propType)] || subProp.propType : undefined
        };

        weaponCache.set(key, payload);
        return NextResponse.json(payload, {
          headers: { 'Cache-Control': 'public, max-age=21600' }
        });
      } catch {
        // tenta próximo idioma
      }
    }
  }

  // 2. Fallback: genshin-db-api por nome
  if (name) {
    for (const lang of ['Portuguese', 'English'] as const) {
      try {
        const res = await fetch(
          `https://genshin-db-api.vercel.app/api/v5/weapons?query=${encodeURIComponent(
            name
          )}&resultLanguage=${lang}`,
          { headers: { 'User-Agent': 'TeyvatNexus/3.0' }, next: { revalidate: 86400 } }
        );
        if (!res.ok) continue;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const d = (await res.json()) as any;
        if (!d || d.error || !d.name) continue;

        const refinements = ['r1', 'r2', 'r3', 'r4', 'r5']
          .map((k) => cleanDesc(d[k]?.description || ''))
          .filter(Boolean);
        const payload: WeaponDetailResponse = {
          id: id || String(d.id || ''),
          name: cleanDesc(d.name),
          rarity: Number(d.rarity || 5),
          type: cleanDesc(d.weaponText || 'Arma'),
          description: cleanDesc(d.description),
          passiveName: cleanDesc(d.effectName),
          passiveR1: refinements[0] || cleanDesc(d.effectTemplateRaw),
          passiveR5: refinements[4] || '',
          refinements,
          baseAtkMin: d.baseAtkValue ? Math.round(Number(d.baseAtkValue)) : undefined,
          subStatLabel: cleanDesc(d.mainStatText || '') || undefined
        };

        weaponCache.set(key, payload);
        return NextResponse.json(payload, {
          headers: { 'Cache-Control': 'public, max-age=21600' }
        });
      } catch {
        // tenta próximo idioma
      }
    }
  }

  return NextResponse.json({
    id,
    name,
    rarity: 5,
    type: 'Arma',
    description: '',
    passiveName: '',
    passiveR1: '',
    passiveR5: ''
  });
}
