import { readdir, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public')
const source = path.join(publicDir, 'assets/originals')
const target = path.join(publicDir, 'assets')
await mkdir(target, { recursive: true })
let files = []
try { files = await readdir(source) } catch { console.log('Nenhum PNG original em public/assets/originals; nada a otimizar.'); process.exit(0) }
for (const file of files.filter(name => name.toLowerCase().endsWith('.png'))) {
  const name = path.parse(file).name
  await sharp(path.join(source, file)).webp({ quality: 82, effort: 6 }).toFile(path.join(target, `${name}.webp`))
  console.log(`Gerado ${name}.webp`)
}
