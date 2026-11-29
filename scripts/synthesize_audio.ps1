param(
    [string]$VoiceToken = 'MSTTS_V110_frFR_HortenseM'
)

# À lancer sous Windows après compile_content.py. Les fichiers déjà créés sont repris.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$audioRoot = Join-Path $projectRoot 'tmp/parcours/audio'
$jobsPath = Join-Path $projectRoot 'tmp/parcours/audio-jobs.json'
$jobs = Get-Content -LiteralPath $jobsPath -Raw -Encoding UTF8 | ConvertFrom-Json
New-Item -ItemType Directory -Path $audioRoot -Force | Out-Null
$voice = New-Object -ComObject SAPI.SpVoice
$token = New-Object -ComObject SAPI.SpObjectToken
$token.SetId("HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Speech_OneCore\Voices\Tokens\$VoiceToken")
$voice.Voice = $token
$failures = @()
foreach ($job in $jobs) {
    $targetPath = Join-Path $audioRoot ($job.id + '.wav')
    if ((Test-Path -LiteralPath $targetPath) -and (Get-Item -LiteralPath $targetPath).Length -gt 44) { continue }
    $stream = New-Object -ComObject SAPI.SpFileStream
    try {
        $stream.Open($targetPath, 3)
        $voice.AudioOutputStream = $stream
        $voice.Speak($job.ssml, 264) | Out-Null
    } catch {
        $failures += @{ id = $job.id; error = $_.Exception.Message }
    } finally {
        $stream.Close()
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($stream)
    }
}
ConvertTo-Json -InputObject @($failures) -Depth 4 | Set-Content -LiteralPath (Join-Path $projectRoot 'tmp/parcours/audio-errors.json') -Encoding UTF8
[void][Runtime.InteropServices.Marshal]::ReleaseComObject($voice)
[void][Runtime.InteropServices.Marshal]::ReleaseComObject($token)
if ($failures.Count) { throw "$($failures.Count) enregistrement(s) en échec. Voir audio-errors.json." }
Write-Output "$($jobs.Count) enregistrements disponibles."
