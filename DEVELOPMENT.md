# 开发与打包说明

本文记录 webbrowser 的打包流程，以及开发过程中踩过的坑，避免重复犯错。

## 一、打包流程

打包必须在 **Linux（fnOS NAS）** 上完成，因为 Windows 版 fnpack 会丢失 Linux 二进制的可执行位（见下方「坑 1」）。

完整流程（手动）：

```bash
# 1) 本地打包源码（排除 .git / dist / .chromium-cache / 证书 / 本地工具）
tar -czf _src.tgz --exclude=.git --exclude=dist --exclude=.chromium-cache \
  --exclude=developer.key --exclude=developer.csr --exclude=developer.crt --exclude=fnpack.exe .

# 2) 上传源码与私钥到 NAS
pscp _src.tgz developer.key brian@NAS:

# 3) NAS 上解包（Windows tar 会丢 shell 可执行位，需补回）+ 打包两个架构
tar -xzf ~/_src.tgz -C ~/fnb
chmod +x ~/fnb/build.sh ~/fnb/scripts/*.sh ~/fnb/cmd/*
cp ~/developer.key ~/fnb-sign/developer.key
cd ~/fnb
FNPACK_BIN=~/fnpack-1.3.4 ./build.sh x64            # 版本 +1
FNPACK_BIN=~/fnpack-1.3.4 ./build.sh arm64 --no-bump # 同版本

# 4) 下载产物 dist/webbrowser-{版本}-{架构}.fpk 到本地

# 5) 同步本地版本号（manifest 的 version、server.py 的 APP_VERSION）
```

## 二、构建脚本说明

- `build.sh`：Linux 上运行，自动把 patch 版本号 +1（1.0.4 → 1.0.5），按架构打包，输出 `dist/webbrowser-{版本}-{架构}.fpk`。
- `scripts/fetch-browser.sh`：下载/复用 Chromium headless shell，按架构缓存到项目目录 `.chromium-cache/{x64,arm64}/`。
- 环境变量：`FNPACK_BIN`（fnpack 路径）、`FNPACK_KEY` / `FNPACK_CERT`（签名证书）、`CHROMIUM_CACHE`（缓存位置）。

## 三、踩坑记录（重要教训）

### 坑 1：Windows fnpack 打包会丢 Linux 二进制可执行位

用 Windows 版 fnpack 打包后，包内所有文件都是 `-rw-rw-rw-`（0666），`headless_shell` 和 `cmd/main` 都没有可执行位。装到 NAS 后 Chromium 无法启动。

- **原因**：Windows 文件系统没有「可执行位」概念，fnpack 统一按 0666 打包；`cmd/` 脚本 fnOS 安装时会自动加执行权限，但 `app/browser/headless_shell` 不会。
- **结论**：**必须用 Linux fnpack 打包**。

### 坑 2：打包前忘了同步最新源码到 NAS 构建目录

热更新（直接改已安装实例）不等于更新了 NAS 构建目录 `~/fnb`。若打包前不把本地最新源码同步到 `~/fnb`，打出来的包会**不含最新修复**（曾导致 1.0.4 包缺少「友好错误提示」和「保持提示页」）。

- **结论**：打包前必须同步本地源码 → NAS `~/fnb`（见上方流程第 1~3 步）。

### 坑 3：打包后本地版本号没同步

`build.sh` 在 NAS 上把版本号 +1，但本地 `manifest` 和 `server.py` 的 `APP_VERSION` 不会自动跟随，导致本地与 NAS 版本号不一致。

- **结论**：打包后手动同步本地版本号（见上方流程第 5 步）。

### 坑 4：Chromium 缓存不能放进 `app/` 目录

fnpack 会把 `app/` 整个打进包，若缓存放在 `app/` 下会导致包体积翻倍（含两个架构的 Chromium）。

- **结论**：缓存放项目根目录 `.chromium-cache/`（不在 `app/` 下），并加入 `.gitignore`。

### 坑 5：shell 脚本必须 LF 行尾

Windows git 检出时可能把文件转成 CRLF，导致 `cmd/main`、`build.sh`、`scripts/*.sh` 在 Linux 上 `bash` 解析报错（`syntax error near unexpected token $'{\r'`）。

- **结论**：已用 `.gitattributes` 强制这些文件 `eol=lf`；改动后如遇同类报错，先检查行尾。

### 坑 6：Windows tar 打包会丢 shell 脚本的可执行位

从 Windows 用 `tar` 打包源码再上传 NAS 解包后，`build.sh`、`scripts/*.sh`、`cmd/*` 会变成 0644（不可执行），直接 `./build.sh` 报 `Permission denied`。

- **结论**：NAS 解包后必须 `chmod +x ~/fnb/build.sh ~/fnb/scripts/*.sh ~/fnb/cmd/*`（见上方流程第 3 步）。
