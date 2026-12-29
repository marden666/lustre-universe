$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$hash = '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'
if ((Test-Path -LiteralPath 'cloudflared.exe') -and (Get-FileHash -LiteralPath 'cloudflared.exe').Hash -eq $hash) {exit 0}
$url = 'https://github.com/cloudflare/cloudflared/releases/download/2026.12.2/cloudflared-windows-amd64.exe'
$size = 56006800
$step = 1048576
$parts = @()
$parameters = @('--parallel','--parallel-max','12')
for ($offset=0; $offset -lt $size; $offset+=$step) {
    $end = [Math]::Min($offset+$step,$size)-1
    $file = "cf-$offset.part"
    $parts += $file
    if ((Test-Path -LiteralPath $file) -and (Get-Item -LiteralPath $file).Length -eq $end+1-$offset) { continue }
    if ($parameters.Length -gt 3) { $parameters += '--next' }
    $parameters += @('-fsSL','--connect-timeout','20','--max-time','240','--range',"$offset-$end",'-o',$file,$url)
}
if ($parameters.Length -gt 3) {
  Write-Host 'Downloading cloudflared from GitHub...'
  & curl.exe @parameters
}
$stream = [IO.File]::Create((Join-Path $PSScriptRoot 'cf-verified.tmp'))
try {
  foreach ($file in $parts) {
    $bytes = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $file))
    $stream.Write($bytes,0,$bytes.Length)
  }
} finally { $stream.Close() }
if ((Get-FileHash -LiteralPath 'cf-verified.tmp').Hash -ne $hash) {throw 'Incomplete download. Run again to resume.'}
Rename-Item -LiteralPath 'cf-verified.tmp' -NewName 'cloudflared.exe'
Write-Host 'SHA256 verified.'
