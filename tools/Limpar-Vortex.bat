<# :
@echo off
setlocal
title Limpeza do Vortex
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8; Invoke-Expression $s"
exit /b
#>

# ---------------------------------------------------------------------------
# Limpeza completa do Vortex (gerenciador de downloads)
# Remove: programa instalado, versao antiga rodando pelo codigo-fonte,
# configuracoes, historico, partes temporarias e inicializacao automatica.
# Arquivos ja baixados so sao removidos se voce confirmar (vao para a Lixeira).
# ---------------------------------------------------------------------------
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName Microsoft.VisualBasic

function Etapa($t) { Write-Host ""; Write-Host "> $t" -ForegroundColor Red }
function Feito($t) { Write-Host "  ok  $t" -ForegroundColor Gray }
function ParaLixeira($p) {
  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin')
}
function Pergunta($msg, $respostaAuto) {
  # VORTEX_LIMPEZA_AUTO: usado apenas pelo teste automático do GitHub
  if ($env:VORTEX_LIMPEZA_AUTO) { Write-Host "$msg $respostaAuto"; return $respostaAuto }
  return (Read-Host $msg)
}
function EhDoVortexDownloader($dir) {
  (Test-Path (Join-Path $dir 'extension\manifest.json')) -or (Test-Path (Join-Path $dir '_internal\yt_dlp'))
}

if (-not $env:VORTEX_LIMPEZA_AUTO) { Clear-Host }
Write-Host ""
Write-Host "  LIMPEZA DO VORTEX" -ForegroundColor Red
Write-Host "  Remove o programa e todos os dados da versão anterior."
Write-Host "  Seus arquivos baixados NÃO são apagados, a menos que você confirme."
Write-Host ""
if ((Pergunta "  Continuar? (S/N)" "S") -notmatch '^[sS]') { exit }

# 1. Fechar todas as instancias (instalada e a antiga pelo codigo-fonte)
Etapa "Fechando o Vortex"
Get-Process -Name Vortex | Where-Object { $_.Path -and (EhDoVortexDownloader (Split-Path $_.Path)) } | Stop-Process -Force
Get-CimInstance Win32_Process -Filter "Name like 'python%'" |
  Where-Object { $_.CommandLine -match 'run\.py|-m vortex' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 1
Feito "processos encerrados"

# 2. Descobrir a pasta de downloads antes de apagar as configuracoes
$appData  = Join-Path $env:APPDATA 'Vortex'
$appData2 = Join-Path $env:APPDATA 'VortexDownloader'
$settings = Join-Path $appData2 'settings.json'
if (-not (Test-Path $settings)) { $settings = Join-Path $appData 'settings.json' }
$dl = Join-Path $env:USERPROFILE 'Downloads\Vortex'
if (Test-Path $settings) {
  try {
    $cfg = Get-Content $settings -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($cfg.download_dir) { $dl = $cfg.download_dir }
  } catch {}
}

# 3. Desinstalar a versao instalada
Etapa "Desinstalando o programa"
$id = '{8F3C2A51-6D2B-4E8A-9C11-5B7E2D4A9F10}_is1'
$chaves = @(
  "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$id",
  "HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\$id",
  "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$id"
)
$achou = $false
foreach ($k in $chaves) {
  $u = (Get-ItemProperty -Path $k).UninstallString
  if ($u) {
    $exe = $u.Trim('"')
    Start-Process -FilePath $exe -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait
    $t = 0
    while ((Test-Path $exe) -and ($t -lt 90)) { Start-Sleep -Seconds 1; $t++ }
    $achou = $true
    Feito "desinstalado"
  }
}
if (-not $achou) { Feito "nenhuma instalação registrada" }

# 4. Restos da instalacao (somente pastas que sao deste Vortex)
Etapa "Removendo restos"
$pastasApp = @("$env:ProgramFiles\Vortex", "${env:ProgramFiles(x86)}\Vortex", "$env:LOCALAPPDATA\Programs\Vortex")
foreach ($p in $pastasApp) {
  if ((Test-Path $p) -and (EhDoVortexDownloader $p)) { Remove-Item $p -Recurse -Force; Feito "apagado $p" }
}
$shell = New-Object -ComObject WScript.Shell
$atalhos = @(
  "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
  "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
  [Environment]::GetFolderPath('Desktop'),
  "$env:PUBLIC\Desktop"
)
foreach ($pasta in $atalhos) {
  Get-ChildItem -Path $pasta -Filter 'Vortex*.lnk' | ForEach-Object {
    $alvo = $shell.CreateShortcut($_.FullName).TargetPath
    if ($pastasApp | Where-Object { $alvo -like "$_*" }) { Remove-Item $_.FullName -Force; Feito "atalho removido: $($_.Name)" }
  }
}
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$val = (Get-ItemProperty -Path $run).Vortex
if ($val -and $val -match '--minimized') { Remove-ItemProperty -Path $run -Name Vortex; Feito "inicialização automática removida" }

# 5. Configuracoes, historico e partes temporarias
Etapa "Apagando configurações e histórico"
foreach ($f in 'settings.json', 'downloads.json', 'settings.tmp', 'downloads.tmp') {
  $arq = Join-Path $appData $f
  if (Test-Path $arq) { Remove-Item $arq -Force; Feito "apagado $f" }
}
if ((Test-Path $appData) -and -not (Get-ChildItem $appData -Force)) { Remove-Item $appData -Force }
if (Test-Path $appData2) { Remove-Item $appData2 -Recurse -Force; Feito "dados da versão 2 apagados" }
$temp = Join-Path $dl '.vortex-temp'
if (Test-Path $temp) { Remove-Item $temp -Recurse -Force; Feito "partes temporárias apagadas" }

# 6. Versao antiga pelo codigo-fonte (pasta com run.py e .venv)
Etapa "Procurando a versão antiga (código-fonte)"
$raizes = @((Join-Path $env:USERPROFILE 'Downloads'), [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('MyDocuments'))
$antigas = Get-ChildItem -Path $raizes -Directory -Recurse -Depth 3 -Force |
  Where-Object { (Test-Path (Join-Path $_.FullName 'run.py')) -and (Test-Path (Join-Path $_.FullName 'vortex\manager.py')) }
if (-not $antigas) { Feito "nenhuma encontrada" }
foreach ($a in $antigas) {
  Write-Host "  encontrada: $($a.FullName)"
  if ((Pergunta "  Enviar esta pasta para a Lixeira? (S/N)" "N") -match '^[sS]') { ParaLixeira $a.FullName; Feito "enviada para a Lixeira" }
}

# 7. Arquivos baixados (opcional)
if (Test-Path $dl) {
  $n = (Get-ChildItem $dl -Recurse -File -Force | Measure-Object).Count
  Etapa "Seus downloads: $dl ($n arquivos)"
  if ((Pergunta "  Enviar também os arquivos baixados para a Lixeira? (S/N)" "N") -match '^[sS]') {
    ParaLixeira $dl; Feito "enviados para a Lixeira"
  } else { Feito "mantidos" }
}

Write-Host ""
Write-Host "  Concluído." -ForegroundColor Red
Write-Host "  Último passo, manual: no Chrome/Edge abra chrome://extensions (ou edge://extensions)"
Write-Host "  e clique em Remover na extensão 'Vortex Downloader'."
Write-Host ""
if (-not $env:VORTEX_LIMPEZA_AUTO) { Read-Host "  Pressione Enter para fechar" }
exit 0
