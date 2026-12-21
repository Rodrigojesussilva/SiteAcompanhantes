$ErrorActionPreference = 'Stop'

$backEndPath = Join-Path $PSScriptRoot '..\back-end'
$env:NODE_PATH = Join-Path $backEndPath 'node_modules'

Push-Location $backEndPath
try {
    npm run dev
}
finally {
    Pop-Location
}
