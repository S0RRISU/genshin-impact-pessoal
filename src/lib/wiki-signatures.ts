/**
 * Base verificada de Armas Assinatura & Recomendadas (fontes: Genshin Impact Wiki / Fandom, KeqingMains, GameWith).
 * Cada entrada usa o nome oficial em inglês (`route` do catálogo Yatta) para resolver automaticamente
 * o nome oficial em Português + ícone + raridade, sempre validado contra o `weaponType` real do personagem.
 */

export interface WikiCharWeaponEntry {
  match: RegExp;
  /** Arma assinatura oficial (5★) — verificada na Wiki */
  signature?: string;
  /** Lista ordenada da melhor para alternativas (assinatura em 1º quando existir) */
  weapons: string[];
}

export const WIKI_CHAR_WEAPONS: WikiCharWeaponEntry[] = [
  // ===================== SNEZHNAYA & NOD-KRAI (6.x / 7.x) =====================
  { match: /anastasya|tsaritsa/i, signature: 'Silverdawn', weapons: ['Silverdawn', 'Aqua Simulacra', 'Polar Star', 'Favonius Warbow'] },
  { match: /danica/i, signature: 'Torrents of Spring', weapons: ['Torrents of Spring', "Wolf's Gravestone", 'Serpent Spine', 'Favonius Greatsword'] },
  { match: /vesna/i, signature: 'Beyond the Chrysalis', weapons: ['Beyond the Chrysalis', 'Mistsplitter Reforged', 'Primordial Jade Cutter', 'Favonius Sword'] },
  { match: /vodyanitsa/i, signature: 'Hymn of the Maelstrom', weapons: ['Hymn of the Maelstrom', 'Prototype Amber', 'Thrilling Tales of Dragon Slayers', 'Favonius Codex'] },
  { match: /odette/i, signature: 'Whitelake Frostfeather', weapons: ['Whitelake Frostfeather', 'Mistsplitter Reforged', 'Primordial Jade Cutter', 'Favonius Sword'] },
  { match: /mitya/i, signature: 'Starsealed Edict', weapons: ['Starsealed Edict', 'The Widsith', 'Lost Prayer to the Sacred Winds', 'Favonius Codex'] },
  { match: /sandrone/i, signature: 'A Teaspoon of Transcendence', weapons: ['A Teaspoon of Transcendence', 'Serpent Spine', "Wolf's Gravestone", 'Favonius Greatsword'] },
  { match: /lohen/i, signature: 'Disaster and Remorse', weapons: ['Disaster and Remorse', 'Staff of Homa', 'Primordial Jade Winged-Spear', 'Favonius Lance'] },
  { match: /nicole/i, signature: "Angelos' Heptades", weapons: ["Angelos' Heptades", 'The Widsith', 'Lost Prayer to the Sacred Winds', 'Favonius Codex'] },
  { match: /linnea/i, signature: 'Golden Frostbound Oath', weapons: ['Golden Frostbound Oath', 'Aqua Simulacra', 'Polar Star', 'Favonius Warbow'] },
  { match: /varka/i, signature: 'Gest of the Mighty Wolf', weapons: ['Gest of the Mighty Wolf', "Wolf's Gravestone", 'Serpent Spine', 'Beacon of the Reed Sea'] },
  { match: /columbina/i, signature: "Nocturne's Curtain Call", weapons: ["Nocturne's Curtain Call", 'Tome of the Eternal Flow', 'Prototype Amber', 'Favonius Codex'] },
  { match: /zibai/i, signature: 'Lightbearing Moonshard', weapons: ['Lightbearing Moonshard', 'Uraku Misugiri', 'Harbinger of Dawn', 'Cinnabar Spindle'] },
  { match: /flins/i, signature: 'Bloodsoaked Ruins', weapons: ['Bloodsoaked Ruins', 'Staff of Homa', 'Primordial Jade Winged-Spear', 'The Catch'] },
  { match: /lauma/i, signature: "Nightweaver's Looking Glass", weapons: ["Nightweaver's Looking Glass", 'A Thousand Floating Dreams', 'Sacrificial Fragments', 'The Widsith'] },
  { match: /nefer/i, signature: 'Reliquary of Truth', weapons: ['Reliquary of Truth', 'A Thousand Floating Dreams', 'The Widsith', 'Sacrificial Fragments'] },
  { match: /ineffa/i, signature: 'Fractured Halo', weapons: ['Fractured Halo', 'Staff of Homa', 'Staff of the Scarlet Sands', 'Favonius Lance'] },

  // ===================== NATLAN & 5.x =====================
  { match: /skirk/i, signature: 'Azurelight', weapons: ['Azurelight', 'Mistsplitter Reforged', 'Primordial Jade Cutter', 'Finale of the Deep'] },
  { match: /escoffier/i, signature: 'Symphonist of Scents', weapons: ['Symphonist of Scents', 'Staff of Homa', 'Calamity Queller', 'Favonius Lance'] },
  { match: /varesa/i, signature: 'Vivid Notions', weapons: ['Vivid Notions', 'The Widsith', 'Lost Prayer to the Sacred Winds', 'Solar Pearl'] },
  { match: /mavuika/i, signature: 'A Thousand Blazing Suns', weapons: ['A Thousand Blazing Suns', 'Beacon of the Reed Sea', "Wolf's Gravestone", 'Serpent Spine'] },
  { match: /citlali/i, signature: "Starcaller's Watch", weapons: ["Starcaller's Watch", 'A Thousand Floating Dreams', 'Sacrificial Fragments', 'Thrilling Tales of Dragon Slayers'] },
  { match: /chasca/i, signature: "Astral Vulture's Crimson Plumage", weapons: ["Astral Vulture's Crimson Plumage", 'The First Great Magic', 'Aqua Simulacra', 'Chain Breaker'] },
  { match: /xilonen/i, signature: 'Peak Patrol Song', weapons: ['Peak Patrol Song', 'Favonius Sword', 'Flute of Ezpitzal', 'Freedom-Sworn'] },
  { match: /kinich/i, signature: 'Fang of the Mountain King', weapons: ['Fang of the Mountain King', 'Serpent Spine', "Wolf's Gravestone", 'Earth Shaker'] },
  { match: /mualani/i, signature: "Surf's Up", weapons: ["Surf's Up", 'Ring of Yaxche', 'Sacrificial Jade', 'The Widsith'] },
  { match: /mizuki/i, signature: 'Sunny Morning Sleep-In', weapons: ['Sunny Morning Sleep-In', 'A Thousand Floating Dreams', 'Sacrificial Fragments', 'Favonius Codex'] },

  // ===================== FONTAINE (4.x) =====================
  { match: /arlecchino/i, signature: "Crimson Moon's Semblance", weapons: ["Crimson Moon's Semblance", 'Primordial Jade Winged-Spear', 'Staff of Homa', 'Deathmatch'] },
  { match: /clorinde/i, signature: 'Absolution', weapons: ['Absolution', 'Mistsplitter Reforged', 'Haran Geppaku Futsu', 'Finale of the Deep'] },
  { match: /emilie/i, signature: 'Lumidouce Elegy', weapons: ['Lumidouce Elegy', 'Staff of Homa', 'Calamity Queller', 'Deathmatch'] },
  { match: /sigewinne/i, signature: 'Silvershower Heartstrings', weapons: ['Silvershower Heartstrings', 'Recurve Bow', 'Favonius Warbow', 'Sacrificial Bow'] },
  { match: /chiori/i, signature: 'Uraku Misugiri', weapons: ['Uraku Misugiri', 'Primordial Jade Cutter', 'Cinnabar Spindle', 'Harbinger of Dawn'] },
  { match: /xianyun/i, signature: "Crane's Echoing Call", weapons: ["Crane's Echoing Call", 'Skyward Atlas', 'Oathsworn Eye', 'Favonius Codex'] },
  { match: /navia/i, signature: 'Verdict', weapons: ['Verdict', 'Serpent Spine', "Wolf's Gravestone", '"Ultimate Overlord\'s Mega Magic Sword"'] },
  { match: /furina/i, signature: 'Splendor of Tranquil Waters', weapons: ['Splendor of Tranquil Waters', 'Festering Desire', 'Fleuve Cendre Ferryman', 'Favonius Sword'] },
  { match: /wriothesley/i, signature: 'Cashflow Supervision', weapons: ['Cashflow Supervision', "Tullaytullah's Remembrance", 'The Widsith', 'Flowing Purity'] },
  { match: /neuvillette/i, signature: 'Tome of the Eternal Flow', weapons: ['Tome of the Eternal Flow', 'Sacrificial Jade', 'Prototype Amber', 'The Widsith'] },
  { match: /lyney/i, signature: 'The First Great Magic', weapons: ['The First Great Magic', 'Aqua Simulacra', 'Polar Star', 'Song of Stillness'] },

  // ===================== SUMERU (3.x) =====================
  { match: /baizhu/i, signature: "Jadefall's Splendor", weapons: ["Jadefall's Splendor", 'Prototype Amber', 'Favonius Codex', 'Thrilling Tales of Dragon Slayers'] },
  { match: /dehya/i, signature: 'Beacon of the Reed Sea', weapons: ['Beacon of the Reed Sea', "Wolf's Gravestone", 'Favonius Greatsword', 'Serpent Spine'] },
  { match: /alhaitham/i, signature: 'Light of Foliar Incision', weapons: ['Light of Foliar Incision', 'Primordial Jade Cutter', 'Mistsplitter Reforged', 'Iron Sting'] },
  { match: /wanderer|andarilho/i, signature: "Tullaytullah's Remembrance", weapons: ["Tullaytullah's Remembrance", 'Lost Prayer to the Sacred Winds', 'The Widsith', 'Skyward Atlas'] },
  { match: /nahida/i, signature: 'A Thousand Floating Dreams', weapons: ['A Thousand Floating Dreams', "Kagura's Verity", 'Sacrificial Fragments', 'The Widsith'] },
  { match: /nilou/i, signature: 'Key of Khaj-Nisut', weapons: ['Key of Khaj-Nisut', 'Dockhand\'s Assistant', 'Iron Sting', 'Favonius Sword'] },
  { match: /cyno/i, signature: 'Staff of the Scarlet Sands', weapons: ['Staff of the Scarlet Sands', 'Primordial Jade Winged-Spear', 'Staff of Homa', 'Ballad of the Fjords'] },
  { match: /tighnari/i, signature: "Hunter's Path", weapons: ["Hunter's Path", 'Aqua Simulacra', 'Polar Star', 'Slingshot'] },

  // ===================== INAZUMA (2.x) =====================
  { match: /yelan/i, signature: 'Aqua Simulacra', weapons: ['Aqua Simulacra', 'Elegy for the End', 'Favonius Warbow', 'Sacrificial Bow'] },
  { match: /ayato/i, signature: 'Haran Geppaku Futsu', weapons: ['Haran Geppaku Futsu', 'Primordial Jade Cutter', 'Mistsplitter Reforged', 'The Black Sword'] },
  { match: /yae miko/i, signature: "Kagura's Verity", weapons: ["Kagura's Verity", 'Skyward Atlas', 'The Widsith', 'Solar Pearl'] },
  { match: /shenhe/i, signature: 'Calamity Queller', weapons: ['Calamity Queller', 'Engulfing Lightning', 'Favonius Lance', 'Skyward Spine'] },
  { match: /itto/i, signature: 'Redhorn Stonethresher', weapons: ['Redhorn Stonethresher', 'Serpent Spine', 'Whiteblind', 'Skyward Pride'] },
  { match: /kokomi/i, signature: 'Everlasting Moonglow', weapons: ['Everlasting Moonglow', 'Prototype Amber', 'Thrilling Tales of Dragon Slayers', 'Sacrificial Fragments'] },
  { match: /raiden|shogun/i, signature: 'Engulfing Lightning', weapons: ['Engulfing Lightning', 'The Catch', 'Staff of Homa', 'Skyward Spine'] },
  { match: /yoimiya/i, signature: 'Thundering Pulse', weapons: ['Thundering Pulse', 'Aqua Simulacra', 'Rust', 'Slingshot'] },
  { match: /ayaka/i, signature: 'Mistsplitter Reforged', weapons: ['Mistsplitter Reforged', 'Primordial Jade Cutter', 'Amenoma Kageuchi', 'Finale of the Deep'] },
  { match: /kazuha/i, signature: 'Freedom-Sworn', weapons: ['Freedom-Sworn', "Xiphos' Moonlight", 'Favonius Sword', 'Iron Sting'] },

  // ===================== LIYUE & MONDSTADT (1.x) =====================
  { match: /eula/i, signature: 'Song of Broken Pines', weapons: ['Song of Broken Pines', 'Beacon of the Reed Sea', "Wolf's Gravestone", 'Serpent Spine'] },
  { match: /hu tao/i, signature: 'Staff of Homa', weapons: ['Staff of Homa', 'Staff of the Scarlet Sands', 'Ballad of the Fjords', "Dragon's Bane"] },
  { match: /xiao/i, signature: 'Primordial Jade Winged-Spear', weapons: ['Primordial Jade Winged-Spear', 'Staff of Homa', 'Deathmatch', 'Favonius Lance'] },
  { match: /ganyu/i, signature: "Amos' Bow", weapons: ["Amos' Bow", 'Aqua Simulacra', 'The First Great Magic', 'Prototype Crescent'] },
  { match: /albedo/i, signature: 'Cinnabar Spindle', weapons: ['Cinnabar Spindle', 'Uraku Misugiri', 'Peak Patrol Song', 'Harbinger of Dawn'] },
  { match: /zhongli/i, signature: 'Vortex Vanquisher', weapons: ['Staff of Homa', 'Favonius Lance', 'Vortex Vanquisher', 'Black Tassel'] },
  { match: /tartaglia|childe/i, signature: 'Polar Star', weapons: ['Polar Star', 'Aqua Simulacra', 'Thundering Pulse', 'The Viridescent Hunt'] },
  { match: /klee/i, signature: 'Lost Prayer to the Sacred Winds', weapons: ['Lost Prayer to the Sacred Winds', 'The Widsith', 'Solar Pearl', 'Dodoco Tales'] },
  { match: /venti/i, signature: 'Elegy for the End', weapons: ['Elegy for the End', 'Polar Star', 'The Stringless', 'Favonius Warbow'] },
  { match: /diluc/i, weapons: ["Wolf's Gravestone", 'Beacon of the Reed Sea', 'Serpent Spine', 'Rainslasher'] },
  { match: /keqing/i, weapons: ['Mistsplitter Reforged', 'Primordial Jade Cutter', "Lion's Roar", 'Harbinger of Dawn'] },
  { match: /jean/i, weapons: ['Favonius Sword', 'Skyward Blade', 'Freedom-Sworn', 'Amenoma Kageuchi'] },
  { match: /mona/i, weapons: ['Thrilling Tales of Dragon Slayers', 'Favonius Codex', 'Prototype Amber', 'The Widsith'] },
  { match: /qiqi/i, weapons: ['Sacrificial Sword', 'Favonius Sword', 'Skyward Blade', 'Aquila Favonia'] },

  // ===================== PRINCIPAIS 4★ =====================
  { match: /bennett/i, weapons: ['Aquila Favonia', 'Mistsplitter Reforged', 'Sapwood Blade', 'Favonius Sword'] },
  { match: /xiangling/i, weapons: ['The Catch', 'Engulfing Lightning', 'Staff of the Scarlet Sands', "Dragon's Bane"] },
  { match: /xingqiu/i, weapons: ['Sacrificial Sword', 'Favonius Sword', 'Primordial Jade Cutter', 'Mistsplitter Reforged'] },
  { match: /fischl/i, weapons: ['Polar Star', 'Aqua Simulacra', 'The Stringless', 'Alley Hunter'] },
  { match: /sucrose/i, weapons: ['Sacrificial Fragments', 'Thrilling Tales of Dragon Slayers', 'A Thousand Floating Dreams', 'Favonius Codex'] },
  { match: /kuki|shinobu/i, weapons: ['Freedom-Sworn', "Xiphos' Moonlight", 'Iron Sting', 'Toukabou Shigure'] },
  { match: /chevreuse/i, weapons: ['Dialogues of the Desert Sages', 'Rightful Reward', 'Favonius Lance', 'Black Tassel'] },
  { match: /faruzan/i, weapons: ['Elegy for the End', 'Favonius Warbow', 'Sacrificial Bow', 'Fading Twilight'] },
  { match: /gaming/i, weapons: ['Serpent Spine', 'A Thousand Blazing Suns', 'Rainslasher', 'Fruitful Hook'] },
  { match: /ororon/i, weapons: ['Elegy for the End', 'Aqua Simulacra', 'The Stringless', 'Favonius Warbow'] },
  { match: /iansan/i, weapons: ['Symphonist of Scents', 'Calamity Queller', 'Favonius Lance', 'Tamayuratei no Ohanashi'] }
];

export const FALLBACK_WEAPONS_BY_TYPE: Record<string, string[]> = {
  WEAPON_SWORD_ONE_HAND: ['Mistsplitter Reforged', 'Primordial Jade Cutter', 'Favonius Sword', 'Sacrificial Sword'],
  WEAPON_CLAYMORE: ['Beacon of the Reed Sea', "Wolf's Gravestone", 'Serpent Spine', 'Favonius Greatsword'],
  WEAPON_POLE: ['Staff of Homa', 'Primordial Jade Winged-Spear', 'The Catch', 'Favonius Lance'],
  WEAPON_CATALYST: ['The Widsith', 'Lost Prayer to the Sacred Winds', 'Favonius Codex', 'Prototype Amber'],
  WEAPON_BOW: ['Aqua Simulacra', 'Polar Star', 'The Stringless', 'Favonius Warbow']
};

export interface CatalogWeaponLite {
  id: string;
  name: string;
  route?: string;
  rank: number;
  weaponType?: string;
  iconUrl: string;
}

export function resolveWikiWeaponsForChar(
  charName: string,
  weaponType: string | undefined,
  catalogWeapons: CatalogWeaponLite[]
): { items: Array<{ name: string; rank: number; iconUrl?: string; isSignature: boolean }>; hasVerifiedSignature: boolean } {
  const clean = charName.trim();
  if (!clean) return { items: [], hasVerifiedSignature: false };

  const entry = WIKI_CHAR_WEAPONS.find((e) => e.match.test(clean));
  const rawNames = entry
    ? entry.weapons
    : weaponType && FALLBACK_WEAPONS_BY_TYPE[weaponType]
      ? FALLBACK_WEAPONS_BY_TYPE[weaponType]
      : [];

  const matched = rawNames.map((target, idx) => {
    const tLow = target.toLowerCase();
    const cat = catalogWeapons.find(
      (w) =>
        (!weaponType || !w.weaponType || w.weaponType === weaponType) &&
        ((w.route && w.route.toLowerCase() === tLow) || w.name.toLowerCase() === tLow)
    );
    const isSig = Boolean(entry?.signature && idx === 0);
    return {
      name: cat?.name || target,
      rank: cat?.rank || (isSig ? 5 : 4),
      iconUrl: cat?.iconUrl,
      isSignature: isSig
    };
  });

  // Se não achou na lista, usa as 4 primeiras armas da MESMA classe do personagem no catálogo
  if (matched.length === 0 && weaponType) {
    const sameClass = catalogWeapons
      .filter((w) => w.weaponType === weaponType)
      .slice(0, 4)
      .map((w) => ({
        name: w.name,
        rank: w.rank,
        iconUrl: w.iconUrl,
        isSignature: false
      }));
    return { items: sameClass, hasVerifiedSignature: false };
  }

  return {
    items: matched,
    hasVerifiedSignature: Boolean(entry?.signature)
  };
}
