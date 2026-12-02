import { mkdir, writeFile } from 'node:fs/promises'

const files = [
  ...[
    ['hydro', '水.png'], ['pyro', '火.png'], ['anemo', '风.png'], ['cryo', '冰.png'],
    ['electro', '雷.png'], ['geo', '岩.png'], ['dendro', '草.png'],
  ].map(([element, filename]) => ({
    path: `elements/${element}.png`,
    url: `https://raw.githubusercontent.com/CMHopeSunshine/GenshinWikiMap/master/resources/icon/${encodeURIComponent(filename)}`,
  })),
  { path: 'characters/10000060/avatar.png', url: 'https://enka.network/ui/UI_AvatarIcon_Side_Yelan.png' },
  { path: 'characters/10000060/splash.png', url: 'https://enka.network/ui/UI_Gacha_AvatarImg_Yelan.png' },
  { path: 'characters/10000126/avatar.png', url: 'https://enka.network/ui/UI_AvatarIcon_Side_Zibai.png' },
  { path: 'characters/10000126/splash.png', url: 'https://enka.network/ui/UI_Gacha_AvatarImg_Zibai.png' },
]

for (const asset of files) {
  const response = await fetch(asset.url, { signal: AbortSignal.timeout(20_000) })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) {
    throw new Error(`Asset não validado (${response.status}): ${asset.url}`)
  }
  const destination = new URL(`../public/assets/${asset.path}`, import.meta.url)
  await mkdir(new URL('.', destination), { recursive: true })
  await writeFile(destination, Buffer.from(await response.arrayBuffer()))
  console.log(`${asset.path} <- ${asset.url}`)
}
