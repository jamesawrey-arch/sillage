import { readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const deps = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  '@fontsource-variable/inter',
  '@fontsource-variable/cormorant-garamond',
  'qrcode',
  'dijkstrajs',
  'tailwindcss',
]
let licenses = 'Sillage · third-party notices\n\n'
for (const pkg of deps) {
  const root = 'node_modules/' + pkg + '/'
  const file = (await readdir(root)).find((x) => /^license(\.|$)/i.test(x))
  if (!file) throw Error('Missing license for ' + pkg)
  licenses += pkg + '\n\n' + (await readFile(root + file, 'utf8')) + '\n\n'
}
await writeFile('dist/licenses.txt', licenses)
const photos = JSON.parse(await readFile('catalog/photos.json', 'utf8'))
const credits = Object.entries(photos)
  .map(([name, p]) => [name, p.by, p.source, p.license + ' ' + p.terms, p.original].join('\n'))
  .join('\n\n')
await writeFile(
  'dist/credits.txt',
  'Sillage · Photographs\n\nUnmodified thumbnails. Notes are displayed in circular frames. Individual photo licenses follow. Bottle photos from Open Beauty Facts contributors, https://world.openbeautyfacts.org/data, and Wikimedia Commons. Botanical photographs via Wikimedia Commons.\n\n' +
    credits,
)
const catalog = JSON.parse(await readFile('dist/catalog.json', 'utf8'))
const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((x) => x.isFile() && x.name !== 'sw.js')
  .map((x) => (x.parentPath + '/' + x.name).replaceAll('\\', '/').split('dist/').at(-1))
  .sort()
const hash = createHash('sha256')
for (const f of files) hash.update(f).update(await readFile('dist/' + f))
const worker = await readFile('scripts/worker.js', 'utf8')
await writeFile(
  'dist/sw.js',
  'const version="sillage-' +
    hash.update(worker).digest('hex').slice(0, 16) +
    '", assets=' +
    JSON.stringify(files) +
    ', revision=' +
    JSON.stringify(catalog.revision) +
    ';\n' +
    worker,
)
