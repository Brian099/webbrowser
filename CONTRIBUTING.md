# 贡献指南

感谢你愿意改进 Web浏览器（webbrowser）。

## 提交 Issue

请附上：

- fnOS 版本、设备型号、CPU 架构（x86_64 / arm64）；
- 客户端浏览器版本；
- 复现步骤、预期结果、实际结果；
- 截图或录屏；
- 相关日志：`TRIM_PKGVAR/webbrowser.log`、`TRIM_PKGVAR/remote-browser.log`；
- 远程模式相关的说明（是否访问内网/公网/本地文件）。

## 提交 PR

1. Fork 仓库并从 main 建分支；
2. 不要提交 `app/browser/` 下的 Chromium 二进制、`.chromium-cache/`、`dist/`、安装包、签名私钥；
3. 前端保持 ES Modules，服务端保持 Python 标准库依赖；
4. 改动前确认 `build.sh` 与 `scripts/fetch-browser.sh` 保持 LF 行尾（避免 Windows CRLF 破坏 Linux 脚本）；
5. 说明变更内容、测试方式，以及是否影响 fnOS 网关 / 远程 API / 文件预览。

## 安全

不要公开提交安全漏洞；请通过 GitHub 安全公告或私下联系维护者。
