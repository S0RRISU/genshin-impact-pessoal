import { mkdir, writeFile } from 'node:fs/promises'

const repository = 'theBowja/genshin-db'
const apiBase = `https://api.github.com/repos/${repository}`
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'SORRISU-Genshin-Archive' }

async function getJson(url) {
  const response = await fetch(url, { headers })
  if (!response.ok) throw new Error(`Falha ao buscar ${url}: HTTP ${response.status}`)
  return response.json()
}

const commit = await getJson(`${apiBase}/commits/main`)
const revision = commit.sha
const files = await getJson(`${apiBase}/contents/src/data/English/characters?ref=${revision}`)
const characters = {}
await Promise.all(files.filter((file) => file.name.endsWith('.json')).map(async (file) => {
  const data = await getJson(file.download_url.replace('/main/', `/${revision}/`))
  if (!Number.isInteger(data.id) || typeof data.name !== 'string') return
  characters[String(data.id)] = {
    name: data.name,
    ...(typeof data.elementText === 'string' ? { element: data.elementText } : {}),
    ...(typeof data.region === 'string' ? { nation: data.region } : {}),
    sourceUrl: file.download_url.replace('/main/', `/${revision}/`),
  }
}))

// Genshin-DB's current Zibai entry omits its region. Keep the independently
// sourced, confirmed Liyue attribution explicit and easy to revisit.
characters['10000126'] = {
  name: 'Zibai',
  element: 'Geo',
  nation: 'Liyue',
  sourceUrl: 'https://github.com/theBowja/genshin-db/blob/' + revision + '/src/data/English/characters/zibai.json',
  nationSourceUrl: 'https://gi.gachabase.net/characters/10000126/zibai/release/6.6.0/45197951?lang=en',
  sideIconName: 'UI_AvatarIcon_Side_Zibai',
  portraitIconName: 'UI_AvatarIcon_Zibai',
  splashIconName: 'UI_Gacha_AvatarImg_Zibai',
}

const output = {
  source: `https://github.com/${repository}`,
  revision,
  fetchedAt: new Date().toISOString(),
  characters,
}
await mkdir(new URL('../public/data/characters/', import.meta.url), { recursive: true })
await writeFile(new URL('../public/data/characters/catalog.json', import.meta.url), `${JSON.stringify(output, null, 2)}\n`)
console.log(`Catálogo gerado: ${Object.keys(characters).length} personagens (${revision})`)
