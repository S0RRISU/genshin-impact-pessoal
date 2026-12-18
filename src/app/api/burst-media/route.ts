import { NextRequest, NextResponse } from 'next/server';

/**
 * Mapa de arquivos oficiais de preview da Cutscene de Supremo (Elemental Burst)
 * hospedados na Genshin Impact Wiki (Fandom) para personagens 5★.
 * Para personagens fora do mapa (incluindo lançamentos recentes), fazemos fallback
 * dinâmico na API pública do MediaWiki da Wiki com cache em memória.
 */
const KNOWN_BURST_FILES: Record<string, string[]> = {
  yelan: ['File:Depth-Clarion_Dice_Preview.gif'],
  arlecchino: ['File:Balemoon_Rising_Preview.gif'],
  furina: ['File:Let_the_People_Rejoice_Ousia_Preview.gif', 'File:Let_the_People_Rejoice_Preview.gif'],
  mavuika: ['File:Hour_of_Burning_Skies_Preview.gif'],
  neuvillette: ['File:O_Tides,_I_Have_Returned_Preview.gif'],
  zhongli: ['File:Planet_Befall_Preview.gif'],
  'shogun raiden': ['File:Secret_Art_Musou_Shinsetsu_Preview.gif'],
  'raiden shogun': ['File:Secret_Art_Musou_Shinsetsu_Preview.gif'],
  nahida: ['File:Illusory_Heart_Preview.gif'],
  'kaedehara kazuha': ['File:Kazuha_Slash_Preview.gif'],
  kazuha: ['File:Kazuha_Slash_Preview.gif'],
  'kamisato ayaka': ['File:Kamisato_Art_Soumetsu_Preview.gif'],
  'yae miko': ['File:Great_Secret_Art_Tenko_Kenshin_Preview.gif'],
  xilonen: ['File:Ocelotlicue_Point!_Preview.gif'],
  citlali: ['File:Edict_of_Entwined_Splendor_Preview.gif'],
  varesa: ['File:Guardian_Vent!_Preview.gif'],
  'hu tao': ['File:Spirit_Soother_Preview.gif'],
  albedo: ['File:Rite_of_Progeniture_Tectonic_Tide_Preview.gif'],
  jean: ['File:Dandelion_Breeze_Preview.gif'],
  diluc: ['File:Dawn_Preview.gif'],
  keqing: ['File:Starward_Sword_Preview.gif'],
  mona: ['File:Stellaris_Phantasm_Preview.gif'],
  qiqi: ['File:Adeptus_Art_Preserver_of_Fortune_Preview.gif'],
  tighnari: ['File:Fashioner%27s_Tanglevine_Shaft_Preview.gif'],
  dehya: ['File:Leonine_Bite_Preview.gif'],
  'sangonomiya kokomi': ['File:Nereid%27s_Ascension_Preview.gif'],
  'yumemizuki mizuki': ['File:Anraku_Secret_Spring_Therapy_Preview.gif'],
  escoffier: ['File:Scoring_Cuts_Preview.gif'],
  skirk: ['File:Havoc_Ruin_Preview.gif', 'File:Havoc:_Ruin_Preview.gif'],
  ineffa: ['File:Supreme_Instruction_Cyclonic_Exterminator_Preview.gif'],
  flins: ['File:Ancient_Ritual_Cometh_the_Night_Preview.gif'],
  lauma: ['File:Runo_All_Hearts_Become_the_Beating_Moon_Preview.gif'],
  nefer: ['File:Sacred_Vow_True_Eye%27s_Phantasm_Preview.gif'],
  columbina: ['File:Moonlit_Melancholy_Preview.gif'],
  zibai: ['File:Tri-Sphere_Eminence_Preview.gif'],
  navia: ['File:As_the_Sunlit_Sky%27s_Singing_Salute_Preview.gif'],
  clorinde: ['File:Last_Lightfall_Preview.gif'],
  alhaitham: ['File:Particular_Field_Fetters_of_Phenomena_Preview.gif'],
  xiao: ['File:Bane_of_All_Evil_Preview.gif'],
  wanderer: ['File:Kyougen_Five_Ceremonial_Plays_Preview.gif'],
  venti: ['File:Wind%27s_Grand_Ode_Preview.gif'],
  ganyu: ['File:Celestial_Shower_Preview.gif'],
  shenhe: ['File:Divine_Maiden%27s_Deliverance_Preview.gif'],
  xianyun: ['File:Stars_Gather_at_Dusk_Preview.gif'],
  mualani: ['File:Boomsharka-laka_Preview.gif'],
  kinich: ['File:Hail_to_the_Almighty_Dragonlord_Preview.gif'],
  chiori: ['File:Hiyoku_Twin_Blades_Preview.gif'],
  'arataki itto': ['File:Royal_Descent_Behold,_Itto_the_Evil!_Preview.gif']
};

const urlCache = new Map<string, string | null>();

async function resolveWikiFileUrl(fileTitle: string): Promise<string | null> {
  const endpoint = `https://genshin-impact.fandom.com/api.php?action=query&titles=${encodeURIComponent(
    decodeURIComponent(fileTitle)
  )}&prop=imageinfo&iiprop=url&format=json`;
  const res = await fetch(endpoint, {
    headers: { 'User-Agent': 'TeyvatNexus/1.0' },
    next: { revalidate: 86400 }
  });
  if (!res.ok) return null;
  const json = await res.json();
  const pages = json?.query?.pages;
  if (!pages) return null;
  for (const page of Object.values(pages) as Array<{
    imageinfo?: Array<{ url?: string }>;
  }>) {
    const rawUrl = page?.imageinfo?.[0]?.url;
    if (rawUrl) {
      // Remove revisão /revision/latest se quebrar cache ou mantém URL limpa
      return rawUrl.split('/revision/')[0];
    }
  }
  return null;
}

function toEnglishWikiName(charName: string): string {
  const clean = charName.trim();
  const map: Record<string, string> = {
    'shogun raiden': 'Raiden Shogun',
    viajante: 'Traveler',
    andarilho: 'Wanderer',
    childe: 'Tartaglia',
    'bárbara': 'Barbara',
    barbara: 'Barbara',
    'hutao': 'Hu Tao'
  };
  return map[clean.toLowerCase()] || clean;
}

async function searchCharacterBurstGif(charName: string): Promise<string | null> {
  const enName = toEnglishWikiName(charName);

  // 1) Busca arquivos de Preview.gif ligados à página do personagem
  const pageImagesUrl = `https://genshin-impact.fandom.com/api.php?action=query&titles=${encodeURIComponent(
    enName
  )}&prop=images&imlimit=100&format=json`;
  const res = await fetch(pageImagesUrl, {
    headers: { 'User-Agent': 'TeyvatNexus/2.0' },
    next: { revalidate: 86400 }
  });
  if (res.ok) {
    const json = await res.json();
    const pages = json?.query?.pages;
    if (pages) {
      const gifCandidates: string[] = [];
      for (const page of Object.values(pages) as Array<{
        images?: Array<{ title?: string }>;
      }>) {
        for (const img of page?.images || []) {
          const t = img?.title || '';
          if (
            /_Preview\.gif$/i.test(t) &&
            !/Normal_Attack|Elemental_Skill|Hold|Tap|Plunge|Charged|Dash|Sprint/i.test(t)
          ) {
            gifCandidates.push(t);
          }
        }
      }
      const picked = gifCandidates[gifCandidates.length - 1];
      if (picked) {
        const resolved = await resolveWikiFileUrl(picked);
        if (resolved) return resolved;
      }
    }
  }

  // 2) Fallback universal na namespace File (funciona até para personagens recém-lançados no futuro!)
  const searchUrl = `https://genshin-impact.fandom.com/api.php?action=query&list=search&srnamespace=6&srlimit=10&srsearch=${encodeURIComponent(
    `"${enName}" "Preview.gif"`
  )}&format=json`;
  const res2 = await fetch(searchUrl, {
    headers: { 'User-Agent': 'TeyvatNexus/2.0' },
    next: { revalidate: 86400 }
  });
  if (!res2.ok) return null;
  const json2 = await res2.json();
  const hits: Array<{ title?: string }> = json2?.query?.search || [];
  const pickedHit = hits.find(
    (h) =>
      h.title &&
      /_Preview\.gif$/i.test(h.title) &&
      !/Normal_Attack|Elemental_Skill|Hold|Tap|Plunge|Charged/i.test(h.title)
  );
  if (!pickedHit?.title) return null;
  return resolveWikiFileUrl(pickedHit.title);
}

async function searchCharacterTcgDynamicSkin(charName: string): Promise<string | null> {
  const enName = toEnglishWikiName(charName);
  const underscored = enName.replace(/\s+/g, '_');

  // 1) Tenta os padrões oficiais de nome de arquivo Dynamic Skin da Wiki de Genshin
  const directCandidates = [
    `File:${underscored}_Dynamic_Skin.gif`,
    `File:${underscored}_Character_Card_Dynamic_Skin.gif`,
    `File:${underscored}_Dynamic_Skin.webp`
  ];
  for (const title of directCandidates) {
    const url = await resolveWikiFileUrl(title);
    if (url) return url;
  }

  // 2) Fallback: busca na namespace File (6) da Wiki por "<Personagem> Dynamic Skin"
  const searchUrl = `https://genshin-impact.fandom.com/api.php?action=query&list=search&srnamespace=6&srlimit=10&srsearch=${encodeURIComponent(
    `"${enName}" "Dynamic Skin"`
  )}&format=json`;
  const res = await fetch(searchUrl, {
    headers: { 'User-Agent': 'TeyvatNexus/1.0' },
    next: { revalidate: 86400 }
  });
  if (!res.ok) return null;
  const json = await res.json();
  const hits: Array<{ title?: string }> = json?.query?.search || [];
  const picked = hits.find(
    (h) =>
      h.title &&
      /Dynamic_Skin/i.test(h.title) &&
      /\.(gif|webp)$/i.test(h.title) &&
      !/_Avatar|_Icon/i.test(h.title)
  );
  if (!picked?.title) return null;
  return resolveWikiFileUrl(picked.title);
}

export async function GET(request: NextRequest) {
  const name = (request.nextUrl.searchParams.get('name') || '').trim();
  const mode = request.nextUrl.searchParams.get('mode') === 'tcg' ? 'tcg' : 'cutscene';
  if (!name) {
    return NextResponse.json({ url: null, mode }, { status: 400 });
  }

  const key = `${mode}:${name.toLowerCase()}`;
  if (urlCache.has(key)) {
    return NextResponse.json(
      { url: urlCache.get(key), mode },
      { headers: { 'Cache-Control': 'public, max-age=86400' } }
    );
  }

  try {
    let foundUrl: string | null = null;
    if (mode === 'tcg') {
      foundUrl = await searchCharacterTcgDynamicSkin(name);
    } else {
      const curated = KNOWN_BURST_FILES[name.toLowerCase()];
      if (curated) {
        for (const fileTitle of curated) {
          foundUrl = await resolveWikiFileUrl(fileTitle);
          if (foundUrl) break;
        }
      }
      if (!foundUrl) {
        foundUrl = await searchCharacterBurstGif(name);
      }
    }

    urlCache.set(key, foundUrl);
    return NextResponse.json(
      { url: foundUrl, mode },
      { headers: { 'Cache-Control': 'public, max-age=86400' } }
    );
  } catch {
    return NextResponse.json({ url: null, mode });
  }
}
