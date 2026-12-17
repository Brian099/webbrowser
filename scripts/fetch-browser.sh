#!/usr/bin/env bash
set -euo pipefail

# 下载/复用 Chromium headless shell（Playwright 1.52.0 / chromium_headless_shell-1169 / Chromium 136）
# 用法: fetch-browser.sh [auto|x64|arm64]
# Chromium 按架构缓存到项目目录下的 .chromium-cache/{x64,arm64}/，同一架构只下载一次，之后直接复制。
# 放在项目目录内（但不在 app/ 下）更直观、跟随项目，且不会被 fnpack 打进 fpk。
ARCH="${1:-auto}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/app/browser"
CACHE_ROOT="${CHROMIUM_CACHE:-$ROOT/.chromium-cache}"

if [ "$ARCH" = "auto" ]; then
  MACHINE="$(uname -m)"
  case "$MACHINE" in
    x86_64|amd64) ARCH="x64" ;;
    aarch64|arm64) ARCH="arm64" ;;
    *) echo "不支持的架构: $MACHINE" >&2; exit 1 ;;
  esac
fi

case "$ARCH" in
  x64|amd64|x86_64) ZIP="chromium-headless-shell-linux.zip"; ARCH_NORM="x64" ;;
  arm64|arm|aarch64) ZIP="chromium-headless-shell-linux-arm64.zip"; ARCH_NORM="arm64" ;;
  *) echo "用法: $0 [auto|x64|arm64]" >&2; exit 1 ;;
esac

CACHE="$CACHE_ROOT/$ARCH_NORM"

# 缓存没有 → 下载到缓存
if [ ! -x "$CACHE/headless_shell" ]; then
  URL="https://cdn.playwright.dev/dbazure/download/playwright/builds/chromium/1169/$ZIP"
  mkdir -p "$CACHE"
  TMP="$(mktemp -d)"
  echo "下载 $URL"
  curl -L --fail --retry 3 -o "$TMP/chromium.zip" "$URL"
  unzip -q -o "$TMP/chromium.zip" -d "$TMP/extract"
  SHELL_PATH="$(find "$TMP/extract" -name headless_shell -type f | head -1)"
  if [ -z "$SHELL_PATH" ]; then
    echo "未在解压目录中找到 headless_shell" >&2
    exit 1
  fi
  SHELL_DIR="$(dirname "$SHELL_PATH")"
  cp -a "$SHELL_DIR"/. "$CACHE"/
  chmod +x "$CACHE/headless_shell"
  rm -rf "$TMP"
  echo "Chromium ($ARCH_NORM) 已下载到缓存: $CACHE"
else
  echo "Chromium ($ARCH_NORM) 命中缓存: $CACHE"
fi

# 从缓存复制到 app/browser（清空旧架构，保留 NOTICE.txt）
find "$DEST" -mindepth 1 ! -name 'NOTICE.txt' -delete 2>/dev/null || true
mkdir -p "$DEST"
cp -a "$CACHE"/. "$DEST"/
chmod +x "$DEST/headless_shell"
echo "Chromium ($ARCH_NORM) 已就绪: $DEST"
