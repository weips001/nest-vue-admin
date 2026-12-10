// Adapted from the source template bootstrap. Only generic routes can be seeded.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const defaults = {
  'manifest.json': {},
  'pages.json': {
    pages: [{ path: 'pages/home/index' }, { path: 'pages/my/index' }],
  },
}
for (const [name, value] of Object.entries(defaults)) {
  const target = path.join(root, 'src', name)
  if (!fs.existsSync(target))
    fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}
