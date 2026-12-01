# Waits until the local post editor answers, then opens it in Firefox.
# Falls back to the default browser if Firefox is not installed.
param(
    [string]$Url = "http://127.0.0.1:4322"
)

$firefox = @(
    (Join-Path $env:ProgramFiles "Mozilla Firefox\firefox.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Mozilla Firefox\firefox.exe"),
    (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\firefox.exe" -ErrorAction SilentlyContinue).'(default)',
    (Get-ItemProperty "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\firefox.exe" -ErrorAction SilentlyContinue).'(default)'
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

# The editor takes a moment to start, so wait for it (up to 90 seconds).
$ready = $false
for ($i = 0; $i -lt 90 -and -not $ready; $i++) {
    try {
        Invoke-WebRequest -Uri "$Url/api/status" -UseBasicParsing -TimeoutSec 2 | Out-Null
        $ready = $true
    } catch {
        Start-Sleep -Seconds 1
    }
}

if ($firefox) {
    Start-Process -FilePath $firefox -ArgumentList $Url
} else {
    Start-Process $Url
}
