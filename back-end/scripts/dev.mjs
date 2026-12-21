import { spawn } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const jobs = [
  spawn(process.execPath, ['--watch', 'server.mjs'], { cwd: root, stdio: 'inherit', env: { ...process.env, AGE_VERIFICATION_DEV_BYPASS: 'true' } }),
  spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), '--config', resolve(root, '../front-end/vite.config.ts'), '--host', '0.0.0.0'], { cwd: root, stdio: 'inherit' })
]
let stopping = false
const stop = code => {
  if (stopping) return
  stopping = true
  for (const job of jobs) if (job.exitCode === null) job.kill('SIGTERM')
  process.exitCode = code
}
for (const job of jobs) {
  job.on('error', error => { console.error(error); stop(1) })
  job.on('exit', (code, signal) => { if (!stopping) stop(code ?? (signal ? 1 : 0)) })
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))
