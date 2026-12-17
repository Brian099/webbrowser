<#
  webbrowser 一键打包脚本（Windows 本地运行）
  流程：打包源码 → 上传 NAS → NAS 打包 x86/arm64 → 下载产物 → 同步本地版本号
  用法：.\build.ps1 -Pass "NAS密码" [-Nas 192.168.1.111] [-User brian] [-KeyFile developer.key]
#>
param(
    [string]$Nas = "192.168.1.111",
    [string]$User = "brian",
    [string]$Pass = "",
    [string]$KeyFile = "developer.key"
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$pscp  = "C:\Program Files\PuTTY\pscp.exe"
$plink = "C:\Program Files\PuTTY\plink.exe"

if (-not $Pass) { Write-Host "用法: .\build.ps1 -Pass <NAS密码>" -ForegroundColor Yellow; exit 1 }
if (-not (Test-Path $pscp))  { Write-Host "未找到 pscp: $pscp" -ForegroundColor Red; exit 1 }
if (-not (Test-Path $plink)) { Write-Host "未找到 plink: $plink" -ForegroundColor Red; exit 1 }

# 1. 打包源码（排除无关内容）
Write-Host "==> [1/5] 打包源码 ..."
$tgz = Join-Path $Root "_src.tgz"
Remove-Item $tgz -ErrorAction SilentlyContinue
tar -czf $tgz -C $Root `
  --exclude=.git --exclude=dist --exclude=.chromium-cache `
  --exclude=fnpack.exe --exclude=developer.key --exclude=developer.csr --exclude=developer.crt `
  --exclude=build.ps1 --exclude=_src.tgz --exclude=*.fpk --exclude=*.sha256 .
Write-Host "    已打包: $tgz"

# 2. 上传源码与私钥
Write-Host "==> [2/5] 上传源码与私钥 ..."
$key = Join-Path $Root $KeyFile
if (-not (Test-Path $key)) { Write-Host "未找到私钥: $key" -ForegroundColor Red; exit 1 }
& $pscp -batch -pw $Pass $tgz $key "${User}@${Nas}:"
if ($LASTEXITCODE -ne 0) { Write-Host "上传失败" -ForegroundColor Red; exit 1 }

# 3. NAS 上解包 + 打包两个架构
Write-Host "==> [3/5] NAS 上打包 x86 + arm64 ..."
$remote = @'
set -e
tar -xzf ~/_src.tgz -C ~/fnb
chmod +x ~/fnb/build.sh ~/fnb/scripts/*.sh ~/fnb/cmd/*
cp -f ~/__KEYFILE__ ~/fnb-sign/developer.key
chmod 600 ~/fnb-sign/developer.key
cd ~/fnb
FNPACK_BIN=~/fnpack-1.3.4 ./build.sh x64
FNPACK_BIN=~/fnpack-1.3.4 ./build.sh arm64 --no-bump
rm -f ~/fnb-sign/developer.key ~/__KEYFILE__ ~/_src.tgz
echo "NEWVER=$(awk -F'=' '/^version[[:space:]]*=/{gsub(/[[:space:]]/,"",$2); print $2; exit}' manifest)"
'@
$remote = $remote.Replace('__KEYFILE__', $KeyFile)
$out = $remote | & $plink -ssh -batch -pw $Pass "${User}@${Nas}"
$out | ForEach-Object { Write-Host "    $_" }

$newVer = ($out | Where-Object { $_ -match '^NEWVER=' } | ForEach-Object { ($_ -split 'NEWVER=')[1].Trim() } | Select-Object -First 1)
if (-not $newVer) { Write-Host "无法解析新版本号" -ForegroundColor Red; exit 1 }
Write-Host "    新版本号: $newVer"

# 4. 下载产物
Write-Host "==> [4/5] 下载产物 ..."
$dist = Join-Path $Root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
Remove-Item "$dist\*.fpk", "$dist\*.sha256" -ErrorAction SilentlyContinue
foreach ($arch in @("x64", "arm64")) {
    $remoteFile = "~/fnb/dist/webbrowser-${newVer}-${arch}.fpk"
    $localFile  = Join-Path $dist "webbrowser-${newVer}-${arch}.fpk"
    & $pscp -batch -pw $Pass "${User}@${Nas}:$remoteFile" $localFile
    if ($LASTEXITCODE -ne 0) { Write-Host "下载失败: $remoteFile" -ForegroundColor Red; exit 1 }
    $h = (Get-FileHash -Algorithm SHA256 -LiteralPath $localFile).Hash.ToLower()
    Set-Content -LiteralPath "$localFile.sha256" -Value "$h  webbrowser-${newVer}-${arch}.fpk" -NoNewline
    Write-Host "    webbrowser-${newVer}-${arch}.fpk  ($([math]::Round((Get-Item $localFile).Length/1MB,1)) MB)"
}

# 5. 同步本地版本号
Write-Host "==> [5/5] 同步本地版本号 ..."
$manifest = Join-Path $Root "manifest"
$serverpy = Join-Path $Root "app\server\server.py"
$c = Get-Content $manifest -Raw
$c = $c -replace '(?m)^(version[ \t]*=[ \t]*)[0-9.]+', ('$1' + $newVer)
Set-Content -LiteralPath $manifest -Value $c -NoNewline
$c = Get-Content $serverpy -Raw
$c = $c -replace '(APP_VERSION[ \t]*=[ \t]*")[^"]*(")', ('$1' + $newVer + '$2')
Set-Content -LiteralPath $serverpy -Value $c -NoNewline
Write-Host "    本地 manifest / server.py 已同步为 $newVer"

Remove-Item $tgz -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "完成！产物在 $dist" -ForegroundColor Green
