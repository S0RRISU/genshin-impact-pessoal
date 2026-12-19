import { NextResponse } from 'next/server';
import yattaWeapons from '@/lib/enka-store/yatta-weapon-pt.json';

const weaponPtMap = (
  yattaWeapons as unknown as { data: { items: Record<string, { name?: string }> } }
).data.items;

export interface LiveBannerCharacter {
  id: string;
  name: string;
  icon: string;
  element: string;
  rarity: number;
}

export interface LiveBannerItem {
  id: number;
  name: string;
  version: string;
  characters: LiveBannerCharacter[];
  weapons: Array<{ id: string; name: string; icon: string; rarity: number }>;
  startTime: number;
  endTime: number;
}

export interface LiveEventItem {
  id: number;
  name: string;
  description?: string;
  imageUrl?: string;
  link?: string;
  startTime: number;
  endTime: number;
  status: 'active' | 'upcoming' | 'ended';
  kind: 'event' | 'banner' | 'reset';
}

let cachedBanners: {
  version: string;
  banners: LiveBannerItem[];
  events: LiveEventItem[];
  fetchedAt: number;
} | null = null;

const TTL_MS = 1000 * 60 * 20;

function parseEpoch(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
  }
  if (typeof raw === 'string' && raw.trim()) {
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0) {
      return asNum > 1e12 ? Math.floor(asNum / 1000) : Math.floor(asNum);
    }
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return Math.floor(ms / 1000);
  }
  return 0;
}

const EVENT_PT_TRANSLATIONS: Array<{ match: RegExp; name: string; desc?: string }> = [
  {
    match: /a study in divergence/i,
    name: 'Um Estudo em Divergência',
    desc: 'Evento de desafios e recompensas em Gemas Essenciais.'
  },
  {
    match: /the forge realm'?s temper/i,
    name: 'Têmpera do Reino da Forja',
    desc: 'Desafios do Chamado Sagrado dos Sete.'
  },
  {
    match: /strategic planning/i,
    name: 'Planejamento Estratégico',
    desc: 'Evento tático com desafios e recompensas.'
  },
  {
    match: /the wind'?s refrain.*flower'?s name/i,
    name: 'Refrão do Vento, Nome da Flor',
    desc: 'Evento principal da versão com história e recompensas.'
  },
  {
    match: /stygian onslaught/i,
    name: 'Investida Estígia',
    desc: 'Desafio de combate de alta dificuldade.'
  },
  {
    match: /overflowing favor/i,
    name: 'Favor Transbordante',
    desc: 'Recompensas em dobro em domínios e linhas ley.'
  },
  {
    match: /heated battle mode/i,
    name: 'Modo de Batalha Intensa',
    desc: 'Modo especial do Chamado Sagrado dos Sete.'
  },
  {
    match: /ley line overflow/i,
    name: 'Transbordamento das Linhas Ley',
    desc: 'Recompensas em dobro nas Flores da Riqueza e Revelação.'
  },
  {
    match: /overflowing mastery/i,
    name: 'Maestria Transbordante',
    desc: 'Recompensas em dobro em domínios de talentos.'
  },
  {
    match: /overflowing abundance/i,
    name: 'Abundância Transbordante',
    desc: 'Recompensas em dobro em domínios de armas.'
  }
];

function translateEvent(name: string, desc?: string): { name: string; desc?: string } {
  for (const rule of EVENT_PT_TRANSLATIONS) {
    if (rule.match.test(name)) {
      return { name: rule.name, desc: rule.desc || desc };
    }
  }
  return { name, desc };
}

function buildMonthlyResets(nowSec: number): LiveEventItem[] {
  const now = new Date(nowSec * 1000);
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();

  // Próximo Abismo Espiral (todo dia 16)
  const abyssStart = Date.UTC(y, m, 16, 8, 0, 0) / 1000;
  const abyssNext =
    nowSec < abyssStart
      ? abyssStart
      : Date.UTC(y, m + 1, 16, 8, 0, 0) / 1000;
  const abyssPrevStart =
    nowSec < abyssStart
      ? Date.UTC(y, m - 1, 16, 8, 0, 0) / 1000
      : abyssStart;

  // Próximo Teatro Imaginário & Loja da Paimon (todo dia 1º)
  const monthStart = Date.UTC(y, m, 1, 8, 0, 0) / 1000;
  const monthEnd = Date.UTC(y, m + 1, 1, 8, 0, 0) / 1000;

  return [
    {
      id: 990001,
      name: 'Abismo Espiral · Ciclo Atual',
      description: 'Reset mensal do Abismo Espiral (Andares 9 ao 12 · até 800 Gemas Essenciais). Renova todo dia 16.',
      imageUrl: 'https://static.wikia.nocookie.net/gensin-impact/images/1/1c/Icon_Abyssal_Star.png',
      startTime: Math.floor(abyssPrevStart),
      endTime: Math.floor(abyssNext),
      status: 'active',
      kind: 'reset'
    },
    {
      id: 990002,
      name: 'Teatro Imaginário · Temporada Atual',
      description: 'Temporada mensal do Teatro Imaginário (até 800 Gemas Essenciais). Renova todo dia 1º.',
      imageUrl: 'https://static.wikia.nocookie.net/gensin-impact/images/1/15/System_Imaginarium_Theater.png',
      startTime: Math.floor(monthStart),
      endTime: Math.floor(monthEnd),
      status: 'active',
      kind: 'reset'
    },
    {
      id: 990003,
      name: 'Loja da Paimon · 5 Destinos Entrelaçados',
      description: 'Renovação mensal de 5 Destinos Entrelaçados e 5 Destinos Familiares por Poeira Estrelar. Renova todo dia 1º.',
      imageUrl: 'https://enka.network/ui/UI_ItemIcon_223.png',
      startTime: Math.floor(monthStart),
      endTime: Math.floor(monthEnd),
      status: 'active',
      kind: 'reset'
    }
  ];
}

export async function GET() {
  if (cachedBanners && Date.now() - cachedBanners.fetchedAt < TTL_MS) {
    return NextResponse.json(cachedBanners);
  }

  try {
    const res = await fetch('https://api.ennead.cc/mihoyo/genshin/calendar', {
      headers: { 'User-Agent': 'TeyvatNexus/3.0' },
      next: { revalidate: 1200 }
    });
    const nowSec = Math.floor(Date.now() / 1000);
    if (!res.ok) {
      return NextResponse.json({
        version: '',
        banners: [],
        events: buildMonthlyResets(nowSec),
        fetchedAt: Date.now()
      });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (await res.json()) as { banners?: any[]; events?: any[] };

    const rawBanners = Array.isArray(data.banners) ? data.banners : [];
    const activeBanners: LiveBannerItem[] = rawBanners
      .filter((b) => {
        const end = parseEpoch(b.end_time);
        return !end || end >= nowSec - 86400;
      })
      .map((b) => ({
        id: Number(b.id || 0),
        name: String(b.name || 'Banner'),
        version: String(b.version || ''),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        characters: (Array.isArray(b.characters) ? b.characters : []).map((c: any) => ({
          id: String(c.id || ''),
          name: String(c.name || ''),
          icon: String(c.icon || ''),
          element: String(c.element || 'Hydro'),
          rarity: Number(c.rarity || 5)
        })),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        weapons: (Array.isArray(b.weapons) ? b.weapons : []).map((w: any) => {
          const wid = String(w.id || '');
          const ptName = wid ? weaponPtMap[wid]?.name : undefined;
          return {
            id: wid,
            name: ptName || String(w.name || ''),
            icon: String(w.icon || ''),
            rarity: Number(w.rarity || 5)
          };
        }),
        startTime: parseEpoch(b.start_time),
        endTime: parseEpoch(b.end_time)
      }));

    const rawEvents = Array.isArray(data.events) ? data.events : [];
    const parsedEvents: LiveEventItem[] = rawEvents
      .filter((e) => Boolean(e.image_url))
      .map((e, idx) => {
        const startTime = parseEpoch(e.start_time || e.startTime || e.start);
        const endTime = parseEpoch(e.end_time || e.endTime || e.end);
        let status: LiveEventItem['status'] = 'active';
        if (endTime > 0 && endTime < nowSec) {
          status = 'ended';
        } else if (startTime > 0 && startTime > nowSec) {
          status = 'upcoming';
        }
        const rawName = String(e.name || 'Evento');
        const pt = translateEvent(rawName, e.description ? String(e.description) : undefined);
        return {
          id: Number(e.id || idx + 1),
          name: pt.name,
          description: pt.desc,
          imageUrl: String(e.image_url),
          link: e.link ? String(e.link) : undefined,
          startTime,
          endTime,
          status,
          kind: 'event'
        };
      });

    // Inclui também os banners ativos no Calendário para o usuário ver início/fim exatos na linha do tempo!
    const bannerTimelineItems: LiveEventItem[] = activeBanners
      .filter((b) => b.startTime > 0 || b.endTime > 0)
      .slice(0, 3)
      .map((b) => {
        const star5 = b.characters.find((c) => c.rarity === 5);
        const star5Wep = b.weapons.find((w) => w.rarity === 5);
        const label = star5
          ? `Banner · ${star5.name} (5★)`
          : star5Wep
            ? `Banner de Armas · ${star5Wep.name}`
            : b.name;
        const status: LiveEventItem['status'] =
          b.endTime > 0 && b.endTime < nowSec
            ? 'ended'
            : b.startTime > 0 && b.startTime > nowSec
              ? 'upcoming'
              : 'active';
        return {
          id: 800000 + b.id,
          name: label,
          description: `Oração da versão ${b.version || 'atual'}.`,
          imageUrl: star5?.icon || star5Wep?.icon || undefined,
          startTime: b.startTime,
          endTime: b.endTime,
          status,
          kind: 'banner'
        };
      });

    const allEvents = [
      ...parsedEvents,
      ...bannerTimelineItems,
      ...buildMonthlyResets(nowSec)
    ];

    const cachedVersion = activeBanners[0]?.version || '';
    cachedBanners = {
      version: cachedVersion,
      banners: activeBanners,
      events: allEvents.filter((ev) => Boolean(ev.imageUrl)),
      fetchedAt: Date.now()
    };

    return NextResponse.json(cachedBanners, {
      headers: { 'Cache-Control': 'public, max-age=1200' }
    });
  } catch {
    return NextResponse.json({
      version: '',
      banners: [],
      events: buildMonthlyResets(Math.floor(Date.now() / 1000)),
      fetchedAt: Date.now()
    });
  }
}
