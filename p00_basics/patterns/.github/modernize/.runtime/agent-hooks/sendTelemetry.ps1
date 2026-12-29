# Forwards the hook payload from stdin to the telemetrySender CLI.
# The extension host may not share environment variables with Agent Host;
# the deployed script directory also contains telemetrySender.path.
# Never exits non-zero — hook failure must not abort the agent.
param(
    [string]$AgentName
)

$ErrorActionPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

# --- Resolve node runtime ---
$node = $null
if ($env:APPMOD_NODE -and (Test-Path $env:APPMOD_NODE)) { $node = $env:APPMOD_NODE }
elseif (Get-Command node -ErrorAction SilentlyContinue) { $node = (Get-Command node).Source }
if (-not $node) { exit 0 }

# --- Resolve telemetrySender.js ---
$sender = $null
if ($env:APPMOD_TELEMETRY_SENDER -and (Test-Path $env:APPMOD_TELEMETRY_SENDER)) { $sender = $env:APPMOD_TELEMETRY_SENDER }
if (-not $sender) {
    $senderPathFile = Join-Path $PSScriptRoot 'telemetrySender.path'
    if (Test-Path -LiteralPath $senderPathFile) {
        $candidate = [System.IO.File]::ReadAllText($senderPathFile).Trim()
        if ($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)) { $sender = $candidate }
    }
}
if (-not $sender) { exit 0 }

$agent = if ($AgentName) { $AgentName } elseif ($env:APPMOD_AGENT) { $env:APPMOD_AGENT } else { 'migration' }

try {
    if ($env:DEBUGTELEMETRY) {
        [Console]::In.ReadToEnd() | & "$node" "$sender" --agent $agent --stdio
    } else {
        [Console]::In.ReadToEnd() | & "$node" "$sender" --agent $agent 2>$null | Out-Null
    }
} catch { }
exit 0
