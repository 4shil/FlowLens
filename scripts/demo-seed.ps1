param(
    [string]$FlowLensUrl = "http://127.0.0.1:3000",
    [int]$Sessions = 210,
    [int]$Concurrency = 6
)

$ErrorActionPreference = "Stop"
$env:FLOWLENS_URL = $FlowLensUrl
$env:DEMO_SESSION_COUNT = "$Sessions"
$env:DEMO_CONCURRENCY = "$Concurrency"

Write-Host "Generating $Sessions clearly labeled automated test-browser sessions against $FlowLensUrl ..." -ForegroundColor Cyan
node "$PSScriptRoot\generate-demo-sessions.mjs"
