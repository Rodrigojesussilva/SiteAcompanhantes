import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const backEndRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const path = resolve(backEndRoot, '.env.local')
const prompt = createInterface({ input: stdin, output: stdout })
try {
  const email = (await prompt.question('E-mail administrativo: ')).trim().toLowerCase()
  const password = await prompt.question('Senha administrativa (mínimo 12 caracteres): ')
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Informe um e-mail válido.')
  if (password.length < 12) throw new Error('Use uma senha administrativa com pelo menos 12 caracteres.')
  const existing = existsSync(path) ? readFileSync(path, 'utf8') : ''
  const preserved = existing.split(/\r?\n/).filter(line => !/^\s*(ADMIN_EMAIL|ADMIN_PASSWORD_HASH|DATA_ENCRYPTION_KEY)=/.test(line))
  const existingKey = existing.match(/^\s*DATA_ENCRYPTION_KEY=([a-f\d]{64})\s*$/im)?.[1]
  const passwordHash = await bcrypt.hash(password, 12)
  const key = existingKey || randomBytes(32).toString('hex')
  const content = [...preserved.filter(Boolean), `ADMIN_EMAIL=${email}`, `ADMIN_PASSWORD_HASH=${passwordHash}`, `DATA_ENCRYPTION_KEY=${key}`, ''].join('\n')
  writeFileSync(path, content, { mode: 0o600 })
  console.log('Credenciais administrativas atualizadas em .env.local (arquivo ignorado pelo Git).')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  prompt.close()
}
