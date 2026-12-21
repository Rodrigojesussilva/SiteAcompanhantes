$ErrorActionPreference = 'Stop'

$backEndPath = Join-Path $PSScriptRoot '..\back-end'
$env:NODE_PATH = Join-Path $backEndPath 'node_modules'
$viteCli = Join-Path $backEndPath 'node_modules\vite\bin\vite.js'
node $viteCli --config (Join-Path $PSScriptRoot 'vite.config.ts') --host 0.0.0.0
