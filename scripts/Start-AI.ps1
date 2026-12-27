# Start only the local services for the current Windows session.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
function Test-FrontJournalService([string]$Uri) {
    try {
        return (Invoke-WebRequest -UseBasicParsing -Uri $Uri -TimeoutSec 4).StatusCode -eq 200
    } catch { return $false }
}
if (-not (Test-FrontJournalService 'http://127.0.0.1:11434/api/version')) {
    $env:OLLAMA_HOST = '127.0.0.1:11434'
    $env:OLLAMA_NO_CLOUD = '1'
    Start-Process -FilePath (Get-Command ollama.exe).Source -ArgumentList 'serve' -WindowStyle Hidden
}
if (-not (Test-FrontJournalService 'http://127.0.0.1:11435/')) {
    Start-Process -FilePath (Get-Command node.exe).Source -WorkingDirectory $project -ArgumentList 'scripts/ai-connector.mjs' -WindowStyle Hidden
}
