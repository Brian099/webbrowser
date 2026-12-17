# 安全说明

## 报告漏洞

请不要在公开 Issue 中披露可利用细节。优先使用 GitHub Security Advisory，或通过仓库主页的联系方式私下联系维护者。

请提供：影响版本、复现步骤、影响范围、可能的修复建议。

## 部署建议

- 不要把 18760 端口无保护地暴露到公网，优先通过 fnOS 网关访问；
- 远程 API 默认仅通过 fnOS 网关 Unix socket 开放，TCP 直连返回 403（调试可用 `FNB_REMOTE_ALLOW_TCP=1` 放开）；
- 为 NAS 账号设置强密码与 2FA；
- 定期检查远程 Chromium profile 中的登录态（`TRIM_PKGVAR/remote-profile`）；
- 文件预览需要先在应用中心授权目录，应用仅能访问已授权的 `/vol*` 路径；
- Chromium 以 `--no-sandbox` 运行，这是 NAS 上 headless 浏览器的常见代价，请勿在不信任的环境中长期开启远程浏览器；
- 远程浏览器空闲 30 分钟会自动停止，释放资源。

## 已知安全边界

- 内置 Chromium 启用了 `--ignore-certificate-errors`，自签证书页面可直接打开，但不校验证书链，请自行评估风险；
- 外网访问相当于以 NAS 为代理浏览外网，会消耗 NAS 带宽，请遵守目标网站服务条款。
