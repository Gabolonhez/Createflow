param(
  [ValidateSet("preview", "draft", "final")]
  [string]$Mode = "preview",
  [string]$Scene = "video-3d-studio/scenes/createflow_launch.py",
  [string]$Music = "",
  [string]$Profile = "createflow",
  [int]$ChunkSize = 15
)

$ErrorActionPreference = "Stop"
$ModalToml = Join-Path $HOME ".modal.toml"

if (-not (Test-Path $ModalToml)) {
  Write-Host "Arquivo $ModalToml não encontrado. Conecte a nova conta Modal primeiro:" -ForegroundColor Yellow
  Write-Host "  modal token new --profile $Profile --no-activate" -ForegroundColor Cyan
  exit 1
}

$TomlContent = Get-Content -Raw $ModalToml
$HasProfile = [regex]::IsMatch($TomlContent, "(?m)^\s*\[" + [regex]::Escape($Profile) + "\]\s*$")
if (-not $HasProfile) {
  Write-Host "Perfil Modal '$Profile' ainda não configurado em $ModalToml." -ForegroundColor Yellow
  Write-Host "Conecte a conta nova SEM alterar o perfil padrão executando:" -ForegroundColor White
  Write-Host "  modal token new --profile $Profile --no-activate" -ForegroundColor Cyan
  exit 1
}

$env:MODAL_PROFILE = $Profile
Write-Host "Usando perfil Modal isolado: $Profile (modo=$Mode)" -ForegroundColor Green

$ArgsList = @(
  "run",
  "video-3d-studio/modal_studio.py",
  "--scene", $Scene,
  "--mode", $Mode,
  "--chunk-size", "$ChunkSize"
)

if ($Music -and $Music.Trim().Length -gt 0) {
  $ArgsList += @("--music", $Music.Trim())
}

& modal @ArgsList
exit $LASTEXITCODE
