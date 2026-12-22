# Generates scratch voice lines with the built-in Windows voice, only to preview timing.
# Final video should use the AI-voice files in demo/audio (s1.mp3 ... s9.mp3).
Add-Type -AssemblyName System.Speech
$dir = Join-Path $PSScriptRoot "audio-placeholder"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$scenes = Get-Content (Join-Path $PSScriptRoot "narration.json") -Raw | ConvertFrom-Json
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = 0
foreach ($s in $scenes) {
  $synth.SetOutputToWaveFile((Join-Path $dir "$($s.id).wav"))
  $synth.Speak($s.text)
}
$synth.Dispose()
Get-ChildItem $dir | Select-Object Name, Length
