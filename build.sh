#!/bin/bash
# 构建 webbrowser fpk：版本 +1，支持 x64 / arm64 架构
# 用法: ./build.sh [x64|arm64] [--no-bump]
set -eu

cd "$(dirname "$0")"

# 参数解析
ARCH="x64"
DO_BUMP=1
if [ "$#" -ge 1 ]; then
    case "$1" in
        x64|amd64|x86_64) ARCH="x64" ;;
        arm64|arm|aarch64) ARCH="arm64" ;;
        *) echo "未知架构: $1（支持 x64 / arm64）" >&2; exit 1 ;;
    esac
fi
if [ "$#" -ge 2 ] && [ "$2" = "--no-bump" ]; then
    DO_BUMP=0
fi
PLATFORM="x86"
[ "$ARCH" = "arm64" ] && PLATFORM="arm"

# fnpack 可执行文件
FNPACK_BIN="${FNPACK_BIN:-fnpack}"
if ! command -v "$FNPACK_BIN" >/dev/null 2>&1 && [ ! -x "$FNPACK_BIN" ]; then
    echo "未找到 fnpack（FNPACK_BIN=$FNPACK_BIN），请安装 fnpack 1.3.x 或设置 FNPACK_BIN" >&2
    exit 1
fi

# 版本号
CUR_VERSION="$(awk -F'=' '/^[[:space:]]*version[[:space:]]*=/{gsub(/[[:space:]]/,"",$2); print $2; exit}' manifest)"
if [ -z "$CUR_VERSION" ]; then
    echo "无法从 manifest 读取版本号" >&2
    exit 1
fi
if [ "$DO_BUMP" = "1" ]; then
    IFS='.' read -r MAJOR MINOR PATCH <<< "$CUR_VERSION"
    NEW_VERSION="${MAJOR}.${MINOR}.$((PATCH + 1))"
    echo "版本号: $CUR_VERSION -> $NEW_VERSION"
    sed -i -E "s/^(version[[:space:]]*=[[:space:]]*).*/\1$NEW_VERSION/" manifest
    sed -i -E "s/^(APP_VERSION[[:space:]]*=[[:space:]]*\").*\"/\1$NEW_VERSION\"/" app/server/server.py
else
    NEW_VERSION="$CUR_VERSION"
    echo "版本号（不递增）: $NEW_VERSION"
fi

# 设置 platform
sed -i -E "s/^(platform[[:space:]]*=[[:space:]]*).*/\1$PLATFORM/" manifest
echo "目标架构: $ARCH（platform=$PLATFORM）"

# 准备对应架构的 Chromium（fetch-browser.sh 会自动复用已下载的同架构版本）
echo "准备 Chromium ($ARCH)..."
scripts/fetch-browser.sh "$ARCH"

# 清理临时文件
rm -rf app/server/__pycache__
find app -type d -name __pycache__ -prune -exec rm -rf {} + 2>/dev/null || true
find . -name '.DS_Store' -delete 2>/dev/null || true

mkdir -p dist
rm -f "dist/webbrowser-${NEW_VERSION}-${ARCH}.fpk" "dist/webbrowser-${NEW_VERSION}-${ARCH}.fpk.sha256"

# 签名打包
KEY_FILE="${FNPACK_KEY:-$HOME/fnb-sign/developer.key}"
CERT_FILE="${FNPACK_CERT:-$HOME/fnb-sign/developer.crt}"
if [ -f "$KEY_FILE" ] && [ -f "$CERT_FILE" ]; then
    echo "使用 $KEY_FILE / $CERT_FILE 签名打包..."
    "$FNPACK_BIN" build --key "$KEY_FILE" --cert "$CERT_FILE"
else
    echo "未找到签名证书（$KEY_FILE / $CERT_FILE），使用 --nosign 打包（仅本地调试）..."
    "$FNPACK_BIN" build --nosign
fi

# 重命名产物
OUT="dist/webbrowser-${NEW_VERSION}-${ARCH}.fpk"
if [ -f webbrowser.fpk ]; then
    mv webbrowser.fpk "$OUT"
elif [ -f fn-browser.fpk ]; then
    mv fn-browser.fpk "$OUT"
else
    echo "未找到打包产物（*.fpk）" >&2
    exit 1
fi

( cd dist && sha256sum "webbrowser-${NEW_VERSION}-${ARCH}.fpk" > "webbrowser-${NEW_VERSION}-${ARCH}.fpk.sha256" )

echo "完成: $OUT"
echo "SHA256: $(cd dist && cat "webbrowser-${NEW_VERSION}-${ARCH}.fpk.sha256")"
