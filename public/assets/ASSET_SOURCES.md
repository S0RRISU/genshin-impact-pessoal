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
