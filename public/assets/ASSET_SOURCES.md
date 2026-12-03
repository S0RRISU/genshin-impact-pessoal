# Asset provenance

All images in this directory are original Genshin Impact game assets. No AI-generated artwork is used.

## Element icons

The seven files in `elements/` are copies of the official elemental symbols distributed by [CMHopeSunshine/GenshinWikiMap](https://github.com/CMHopeSunshine/GenshinWikiMap/tree/master/resources/icon):

| Local file | Original file |
| --- | --- |
| `elements/hydro.png` | `resources/icon/水.png` |
| `elements/pyro.png` | `resources/icon/火.png` |
| `elements/anemo.png` | `resources/icon/风.png` |
| `elements/cryo.png` | `resources/icon/冰.png` |
| `elements/electro.png` | `resources/icon/雷.png` |
| `elements/geo.png` | `resources/icon/岩.png` |
| `elements/dendro.png` | `resources/icon/草.png` |

## Character assets

The entries below document the earlier Stage A audit and local copies. They are retained as provenance records; the current interface resolves character portraits and full art through the unified asset patterns documented at the end of this file.

| Character ID | Local files | Enka UI asset identifier |
| --- | --- | --- |
| `10000060` (Yelan) | `characters/10000060/avatar.png`, `splash.png` | `UI_AvatarIcon_Side_Yelan`, `UI_Gacha_AvatarImg_Yelan` |
| `10000106` (Mavuika) | Verified ID-based splash URL (served remotely) | [ScobbleQ/HoYo-Assets · `genshin/splash/10000106.png`](https://github.com/ScobbleQ/HoYo-Assets/blob/main/genshin/splash/10000106.png) |
| `10000126` (Zibai) | `characters/10000126/avatar.png`, `splash.png` | `UI_AvatarIcon_Side_Zibai`, `UI_Gacha_AvatarImg_Zibai` |

The Enka icon identifiers above were verified against the Enka UI CDN before download. Other character icons come from their Enka catalog `SideIconName`; other splash art uses the ID-based path documented by [ScobbleQ/HoYo-Assets](https://github.com/ScobbleQ/HoYo-Assets). A CDN miss displays an explicit pending-art placeholder.

## Regional backgrounds

All files below are authentic Genshin Impact environment images; no AI-generated scenes are used. They are local WebP derivatives organized by region and sized for a viewport background. Liyue uses an environment-only harbor panorama. The Mondstadt crop removes the screenshot's player-name/UID strip. Nod-Krai and Snezhnaya have separate images and separate catalog keys. `teyvat/background.webp` is the neutral fallback used only when no character is selected. The element overlay is a CSS tint and does not change the region image.

| Local asset | Environment | Source |
| --- | --- | --- |
| `regions/teyvat/background.webp` | Neutral island/landscape from the official world-map page | [Genshin Impact official map](https://genshin.hoyoverse.com/m/ko/map) |
| `regions/mondstadt/background.webp` | Mondstadt at sunset; bottom UI/UID strip cropped from source | [HoYoLAB scenery post 3331420](https://www.hoyolab.com/article/3331420) |
| `regions/liyue/background.webp` | Liyue Harbor panorama with mountains, harbor and architecture; no character | [HoYoWiki Liyue panorama](https://wiki.hoyolab.com/pc/genshin/entry/3797?lang=zh-tw) |
| `regions/inazuma/background.webp` | Inazuma cliffside and sakura at dusk | [HoYoLAB post 18641935](https://www.hoyolab.com/article/18641935) |
| `regions/sumeru/background.webp` | Sumeru forest clearing | [Genshin Impact Wiki geography gallery](https://wiki.biligame.com/ys/%E5%9C%B0%E7%90%86%E5%BF%97%E9%A1%BB%E5%BC%A5) |
| `regions/fontaine/background.webp` | Underwater Fortress of Meropide | [RPG Site, Version 4.1 screenshots](https://www.rpgsite.net/news/14836-genshin-impact-version-41-launches-on-september-27-introducing-the-fortress-of-meropide-new-characters-neuvillette-and-wriothesley-and-more) |
| `regions/natlan/background.webp` | Natlan floating islands and landscape | [RPG Site, Version 5.0 screenshots](https://www.rpgsite.net/news/16162-genshin-impact-50-launches-on-august-28-introducing-a-the-nation-of-natlan-adding-new-characters-kinich-mualani-kachina-more) |
| `regions/nodkrai/background.webp` | Moonlit ruins on Nod-Krai's Lempo Isle | [RPG Site, Nod-Krai screenshot gallery](https://www.rpgsite.net/news/18307-genshin-impact-version-luna-i-release-date-september-update-patch) |
| `regions/snezhnaya/background.webp` | Snowy Snezhnaya citadel environment | [Kotaku image of Genshin Impact Version 7.0](https://kotaku.com/igdb/image/upload/t_720p/sc14hvk.jpg) |

The catalog's exact nation string selects only its matching regional asset. An unknown/unconfirmed nation has no mapped background and remains on the neutral app canvas; no nation is inferred from a character's element.

## Layered character visual audit (Stage A)

The initial layer candidates were inspected with their alpha channel composited over both a neutral dark canvas and the local regional scenes. All three source PNGs are 2048 × 1024 and contain fully transparent and partially transparent pixels. Alpha does not mean that the artwork is a character-only cutout:

| Character | Source and verified traits | Stage A decision |
| --- | --- | --- |
| Yelan (`10000060`) | Local Enka UI splash `characters/10000060/splash.png` (`UI_Gacha_AvatarImg_Yelan`); full figure visible, no text or frame; Hydro rings and graphic ornaments are part of the artwork, with no opaque location scene behind her. | Suitable as a transparent foreground illustration over the regional scene. Keep the original effects; do not describe it as an isolated character render. |
| Zibai (`10000126`) | Local Enka UI splash `characters/10000126/splash.png` (`UI_Gacha_AvatarImg_Zibai`); full figure visible, no text or frame; moon/cloud motifs and the equine figure are part of the artwork, with no opaque location scene behind her. | Suitable as a transparent foreground illustration over the regional scene. Keep the original motifs; do not describe it as an isolated character render. |
| Mavuika (`10000106`) | ID-based PNG from [ScobbleQ/HoYo-Assets](https://github.com/ScobbleQ/HoYo-Assets/blob/main/genshin/splash/10000106.png); the character is visible in a motorcycle composition with surrounding silhouettes and large scene effects. The motorcycle artwork reaches the image edge. No text or frame was found. The remote candidate was inspected but not copied into the project. | Keep the current splash-art fallback at its existing scale. The image is scene-bound and does not give the character enough independent space for an enlarged foreground layer. A cleaner verified original render is still needed. |

The Enka CDN/catalog identifier is the source for the local Yelan and Zibai splash files; the Mavuika candidate comes from a community mirror of game artwork, not from Enka's documented UI image endpoint. These repositories and mirrors document asset origin, but do not grant a reuse license for HoYoverse artwork. SORRISU is a personal, non-commercial project; before public or commercial distribution, review HoYoverse's [fan-made content guidelines](https://support.hoyoverse.com/hc/en-us/articles/51005649400729-What-are-the-guidelines-for-creating-and-selling-fan-made-content) and [Genshin Impact terms](https://genshin.hoyoverse.com/en-us/company/terms). No permission for redistribution is asserted here.

## Unified character artwork used by the interface

Character images are resolved from the local numeric character catalog, never from image URLs contained in Enka or HoYoLAB account payloads. The interface uses the Enka UI asset CDN, `https://enka.network/ui/`, only to serve original Genshin UI files identified by the local catalogs. This is independent of the account-data providers and does not use their profile thumbnails:

| UI surface | Asset pattern | Use |
| --- | --- | --- |
| Character cards, overview roster, ranking rows | `UI_AvatarIcon_<Character>.png` | Portrait/face image only |
| Overview highlight, selected character sheet, expanded Akasha build | `UI_Gacha_AvatarImg_<Character>.png` | Full official in-game character artwork |
| Confirmed equipped costume | `UI_Costume_....png` | Only when Enka costume ID matches the local costume catalog |

The asset names come from the checked-in game character catalogs (`data/enka/characters.json` and `data/characters/catalog.json`); additional exact UI identifiers are cross-referenced against [genshin-db's image identifier list](https://github.com/theBowja/genshin-db/blob/main/scripts/imagelist/imagesAll.json). A missing identifier or failed image displays a neutral pending-asset state; it does not fall back to an element symbol, an account-provider thumbnail, or another character image. The CDN mirrors original game files; the artwork remains HoYoverse property. The Yelan, Mavuika, Arlecchino and Zibai portrait/full-art identifiers have been checked, and the transparent full-art examples have real alpha pixels. Not every newest identifier has been individually fetched from this environment, so the UI's image-error fallback remains active.

### Layered artwork composition

The Overview, character sheet and expanded Akasha card place the selected character's original full-art UI image above the character's nation scene. The selected character changes the regional background, while the existing element atmosphere provides its color treatment. Image dimensions are preserved with `object-fit: contain`; modest CSS scaling enlarges the foreground without stretching it. Face cards use the catalog portrait identifier only, regardless of whether build details came from Enka or the base roster. The source label (Enka build / HoYoLAB base) describes data provenance only and no longer selects a different image host or art style.

If an imported playable character is newer than the bundled catalog, SORRISU may query the [public genshin-db character endpoint](https://github.com/theBowja/genshin-db-api) for that character's asset identifiers. It accepts the result only when the returned numeric character ID exactly matches the imported ID, then loads the corresponding PNG from the same UI asset CDN. It does not download PNG files into the project or invent filenames. If the catalog service has not published that character, or the lookup fails, the pending-art fallback remains. The upstream endpoint is community operated and can be unavailable; already bundled mappings keep working independently.

## Enka costume identification

Enka documents `playerInfo.showAvatarInfoList[]` as carrying `avatarId`, `level`, and optional `costumeId`; the costume key is looked up in that avatar's `Costumes` map in `characters.json`. SORRISU retains the original ID and full raw Enka payload. It only derives a costume art URL when the ID exists in the local catalog, the catalog's `avatarId` matches the same character, and the `art` icon name passes the Enka UI identifier check. The UI marks the alternative appearance only after that image loads; an image error returns to the character's regular splash art. This field describes the costume associated with the showcase entry; it is not treated as a list of every outfit unlocked on the account.

The local Enka catalog maps Yelan (`10000060`) costume `206001` to `UI_Costume_YelanCostumeSummer`, with `avatarId: 10000060`. Its image URL `https://enka.network/ui/UI_Costume_YelanCostumeSummer.png` was checked and returned HTTP 200 with `image/png`; the 2048 × 1024 PNG has real alpha transparency. This costume artwork includes its original chair/room composition, so it is an outfit illustration rather than an isolated character render. The checked local snapshot has no costume entries for Zibai (`10000126`) or Mavuika (`10000106`); costume IDs for those characters, or any other IDs absent from this snapshot, remain preserved but do not change their displayed artwork. The catalog is a static snapshot and may lag behind new game data. See the [Enka API field documentation](https://github.com/EnkaNetwork/API-docs/blob/master/api_id.md) and [Enka characters catalog](https://github.com/EnkaNetwork/API-docs/blob/master/store/characters.json).
