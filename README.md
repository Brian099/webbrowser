# Web浏览器（webbrowser）

> 面向飞牛 fnOS 的 Web 浏览器：在 NAS 上运行内置 Chromium，通过飞牛 Connect / 网关，在外网也能访问内网网页应用与公网网站。
>
> **上游项目：** <https://github.com/zyx2402/my-nas-tool>（本仓库为其精简版，仅保留远程浏览器功能）

---

## 1. 这是什么

这是从原「浏览器（fn-browser）」项目中裁剪出的**单一功能版本**：只保留内置远程浏览器，用于在飞牛后台访问内网网页应用与公网网站。

典型场景：NAS 没有公网 IP，但启用了官方「飞牛 Connect」远程访问。此时内网的 `192.168.x.x`、`.local`、路由器后台、Docker 面板等网页应用在外网无法直接打开。本应用在 **NAS 上**运行一个 Chromium，把画面和输入转发到你的浏览器，从而访问这些应用，也可以直接浏览公网网站。

## 2. 工作原理

```
浏览器（飞牛 Connect / 网关 iframe）
        │
        ├── app/www          极简前端：首页收藏夹 + 远程画面 / 地址栏 / 键盘
        └── app/server
              ├── server.py  Python 标准库 HTTP 服务（TCP 18760 + Unix socket app.sock）
              └── remote.py  启动 Chromium headless shell，通过 CDP 转发画面/输入
```

- 应用入口为 fnOS 网关 iframe（`gatewayPrefix=/app/webbrowser`、`gatewaySocket=app.sock`），外网经飞牛 Connect 打开，**无需暴露 18760 端口**；
- 首页提供「钉住网址」收藏夹：把常用网址钉在首页（网格布局），点击即用远程浏览器打开，支持增删改；收藏数据保存在 NAS 上（`pins.json`），换设备访问也能看到同一份收藏；
- 远程 Chromium 分辨率自动跟随窗口（最小宽度 1280，保持桌面布局），适合管理后台类页面；
- 只有远程 input/textarea/contenteditable 获得焦点时才弹本地键盘；
- `window.open` / `target=_blank` 默认同标签打开，兼容内网应用。

## 3. 安装

1. 从 Releases 下载 `webbrowser-*.fpk`（按架构选 `-x64` 或 `-arm64`）；
2. 飞牛管理后台 → 应用中心 → 手动安装本地包；
3. 从应用中心 / 桌面打开「Web浏览器」；
4. 局域网也可直连 `http://NAS地址:18760/`（远程 API 在 TCP 下默认 403）。

### 从源码构建

**构建环境**：需在 Linux（fnOS NAS 或任意 Linux 机器）上用 fnpack 1.3.x 打包。**不要用 Windows 版 fnpack**——它会丢失 `headless_shell` 等无扩展名 Linux 二进制的可执行位，装到 NAS 后 Chromium 无法启动。

**首次准备**：

```bash
# 1. 下载 fnpack 1.3.4（Linux x86 版）
curl -L -o ~/fnpack-1.3.4 https://static2.fnnas.com/fnpack/fnpack-1.3.4-linux-amd64
chmod +x ~/fnpack-1.3.4

# 2. 准备签名证书，放到 ~/fnb-sign/
#    developer.key（私钥，打包完即删）、developer.crt（证书）
```

**打包**（在构建目录，如 `~/fnb`）：

```bash
FNPACK_BIN=~/fnpack-1.3.4 ./build.sh x64            # 版本 +1，打包 x86
FNPACK_BIN=~/fnpack-1.3.4 ./build.sh arm64 --no-bump # 同版本，打包 arm64
```

说明：

- `build.sh` 每次运行自动把 patch 版本号 +1（如 1.0.4 → 1.0.5），并同步 `manifest` 与 `server.py` 的 `APP_VERSION`；`--no-bump` 沿用当前版本（用于同版本打第二个架构）。
- Chromium headless shell 自动缓存到项目目录 `.chromium-cache/{x64,arm64}/`，同一架构只下载一次、之后复用；可用环境变量 `CHROMIUM_CACHE` 覆盖缓存位置。
- 签名证书默认读 `~/fnb-sign/developer.key` + `developer.crt`，可用 `FNPACK_KEY` / `FNPACK_CERT` 覆盖。
- 产物输出到 `dist/webbrowser-{版本}-{架构}.fpk` 及对应 `.sha256`。
- 若本地没有 Chromium，`build.sh` 会先自动下载；也可手动 `./scripts/fetch-browser.sh x64|arm64` 预热缓存。

## 4. 文件预览（HTML 单文件）

支持在文件管理器中右键 `.html` / `.htm` 文件，用「Web浏览器」打开预览（由内置 Chromium 渲染）。

**重要：需要先授权目录。** 应用以独立的 `webbrowser` 用户运行，默认无法读取你的个人文件目录，因此需要在应用中心授权一个目录：

1. 飞牛管理后台 → 应用中心 → **Web浏览器 → 设置 → 授权目录**；
2. 添加存放 HTML 的目录，例如 `/vol1/1000/web`；
3. 授权后，该目录下的 `.html` / `.htm` 文件即可右键用「Web浏览器」打开预览。

> 说明：自包含的 HTML（CSS/JS 全部内联）可完整预览；若 HTML 引用了同目录的外部 css/js/图片，需要授权整个目录才能加载这些兄弟资源。

## 5. 安全与限制

- **访问范围**：内网与公网均可访问（`cmd/main` 启动时已设 `FNB_REMOTE_ALLOW_ANY=1`）。如需只允许内网，在 `cmd/main` 中去掉该环境变量即可。
- **已启用 `--ignore-certificate-errors`**：自签证书 HTTPS 页面可直接打开；代价是不校验证书链，请自行评估风险。
- 远程 API 默认只通过 fnOS 网关 Unix socket 开放，TCP 直连返回 403；调试可设 `FNB_REMOTE_ALLOW_TCP=1`。
- 本地文件预览仅允许 `/vol*` 数据卷路径。
- Chromium 以 `--no-sandbox` 运行（NAS 上 headless 浏览器的常见代价），下载被禁用、音频静音、空闲 30 分钟自动停止。
- 支持 **x86_64** 与 **arm64** 两种架构。
- 登录 Cookie 保存在 NAS 的远程 profile 中，请自行保护 NAS 账号。
- 外网访问会消耗 NAS 带宽，且相当于以 NAS 为代理浏览外网，请遵守目标网站的服务条款。

## 6. 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `FNB_VAR` | `app/var` | 应用数据目录（profile、日志） |
| `FNB_REMOTE_BIN` | 自动探测 | 指定 Chromium/Chrome 可执行文件 |
| `FNB_REMOTE_ALLOW_TCP` | 空 | 设为 `1` 时允许 TCP 直连远程 API |
| `FNB_REMOTE_ALLOW_ANY` | `1` | 设为 `1` 允许访问公网；否则只允许内网地址 |

## 7. 免责声明

本项目为个人开源项目，按「现状」提供。远程浏览、登录第三方站点、暴露端口等行为由使用者自行承担风险；请遵守当地法律与目标网站的服务条款。项目与飞牛（fnOS）官方无隶属关系。

---

**License:** MIT（见 [LICENSE](LICENSE)）。Chromium 以 BSD 风格许可证分发，见 `app/browser/NOTICE.txt`。
