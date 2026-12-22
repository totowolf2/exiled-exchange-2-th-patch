$ErrorActionPreference = 'Stop'

Push-Location (Join-Path $PSScriptRoot 'renderer')
try {
    npm.cmd ci
    if ($LASTEXITCODE) { throw 'Renderer dependency installation failed' }
    npm.cmd run test -- --run
    if ($LASTEXITCODE) { throw 'Renderer tests failed' }
    npm.cmd run build
    if ($LASTEXITCODE) { throw 'Renderer build failed' }
} finally {
    Pop-Location
}

Push-Location (Join-Path $PSScriptRoot 'main')
try {
    npm.cmd ci
    if ($LASTEXITCODE) { throw 'Desktop dependency installation failed' }
    npm.cmd run build
    if ($LASTEXITCODE) { throw 'Desktop build failed' }

    $previousSigning = $env:CSC_IDENTITY_AUTO_DISCOVERY
    try {
        $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
        npm.cmd run package -- --win nsis --x64 --publish never
        if ($LASTEXITCODE) { throw 'Windows installer build failed' }
    } finally {
        $env:CSC_IDENTITY_AUTO_DISCOVERY = $previousSigning
    }
} finally {
    Pop-Location
}
