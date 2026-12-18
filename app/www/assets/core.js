/* 远程内网浏览器 · 精简核心：转义、取值、网址处理与多语言 */

export function esc(value) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function hostOf(url) {
  try {
    return new URL(url).host;
  } catch (err) {
    return String(url || "").replace(/^https?:\/\//, "").split("/")[0];
  }
}

export function avatarStyle(seed) {
  var text = String(seed || "?");
  var hash = 0;
  for (var i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) % 360;
  }
  var h1 = hash;
  var h2 = (hash + 42) % 360;
  return "background:linear-gradient(135deg,hsl(" + h1 + ",62%,46%),hsl(" + h2 + ",70%,38%))";
}

export function avatarText(name, url) {
  var src = String(name || "").trim();
  if (!src) { src = hostOf(url).replace(/^www\./, ""); }
  if (!src) { return "?"; }
  var first = src.charAt(0);
  if (/[\u3400-\u9fff\uf900-\ufaff]/.test(first)) { return first; }
  return first.toUpperCase();
}

export function isPrivateHostname(value) {
  var host = String(value || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) { return false; }
  if (host === "localhost" || host === "::1") { return true; }
  if (/\.(local|lan|home|internal|intranet|corp|localdomain)$/.test(host)) { return true; }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^0\./.test(host)) { return true; }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) { return true; }
  if (/^169\.254\./.test(host)) { return true; }
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)) { return true; }
  if (/^f[cd][0-9a-f]{2}:/.test(host) || /^fe[89ab][0-9a-f]:/.test(host)) { return true; }
  return false;
}

export function normalizeUrl(input) {
  var value = String(input || "").trim();
  if (!value) { return ""; }
  if (/\s/.test(value)) { return ""; }
  var isHostPort = /^[^\/\s:]+:\d+(\/|$)/.test(value);
  if (!isHostPort && /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
    try {
      var parsed = new URL(value);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") { return ""; }
      return parsed.href;
    } catch (err) {
      return "";
    }
  }
  if (/^\/\//.test(value)) { value = "https:" + value; }
  var candidate = value;
  if (isHostPort || !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    var hostPart = candidate.split("/")[0].split("?")[0].split("#")[0];
    var hostname = hostPart.replace(/:\d+$/, "");
    var localish = isPrivateHostname(hostname);
    if (!localish && !isHostPort && hostname.indexOf(".") < 0) { return ""; }
    var protocol = (localish || isHostPort) ? "http://" : "https://";
    candidate = protocol + candidate;
  }
  try {
    var url = new URL(candidate);
    if (!url.hostname) { return ""; }
    if (url.protocol !== "http:" && url.protocol !== "https:") { return ""; }
    return url.href;
  } catch (err2) {
    return "";
  }
}

var I18N = {
  "zh-CN": {
    cancel: "取消",
    close: "关闭",
    home: "首页",
    homeSub: "常用内网应用快捷入口，点击后通过远程浏览器打开。",
    pinsTitle: "已钉住的网址",
    addPin: "添加网址",
    openRemote: "Web浏览器",
    edit: "编辑",
    delete: "删除",
    save: "保存",
    done: "完成",
    manage: "管理",
    nameLabel: "名称",
    urlLabel: "网址",
    invalidUrl: "请输入有效的 http 或 https 网址",
    emptyPins: "还没有钉住的网址",
    emptyPinsSub: "把常用的内网应用地址钉在这里，点击即可在远程浏览器中打开。",
    confirmDeletePin: "确定删除这个网址？",
    pinAdded: "已添加",
    pinUpdated: "已更新",
    deleted: "已删除",
    remoteBack: "后退",
    remoteForward: "前进",
    remoteReload: "刷新",
    remoteGo: "前往",
    remoteUrlPlaceholder: "输入网址或内网地址，如 http://192.168.1.1",
    remoteKeyboard: "键盘",
    remoteSelect: "选择文字",
    remoteExternal: "在外部打开",
    remoteHome: "返回远程桌面",
    remoteFullscreen: "全屏",
    remoteTitle: "Web浏览器",
    remoteStarting: "正在启动 NAS 上的 Chromium…",
    remoteLoading: "正在加载页面…",
    remoteHint: "画面由 NAS 上的 Chromium 实时转发；登录态、Cookie 与下载都保存在 NAS 的远程配置中。",
    remoteGatewayOnly: "远程浏览器只通过 fnOS 网关提供。请从应用中心打开本应用，或设置 FNB_REMOTE_ALLOW_TCP=1 调试。",
    remoteOffline: "远程浏览器连接中断，正在重试…",
    remoteFailed: "远程浏览器启动或操作失败",
    remoteSelectHint: "拖动选中文字，松手后可复制",
    remoteSelectExit: "退出选择文字",
    remoteSelectEmpty: "未选中文字，请拖过一段文字",
    remoteCopyTitle: "复制选中的文字",
    remoteCopy: "复制",
    remoteCopyClose: "关闭",
    remoteCopied: "已复制",
    remoteCopyFailed: "复制失败，请手动选择文本",
    remotePseudoFullscreen: "当前浏览器不支持元素全屏，已切换为沉浸式全屏",
    remoteFullscreenBlocked: "无法在嵌入窗口内全屏",
    remoteFullscreenBlockedBody: "fnOS 的内嵌窗口没有授予全屏权限。已切换为沉浸式；要真正全屏，请在新窗口打开远程桌面。",
    remoteOpenFullscreenWindow: "在新窗口打开",
    remoteExitFullscreen: "退出全屏",
    remoteFullscreenControls: "全屏控制",
    remoteChromeBlocked: "无法打开新窗口，请允许弹出窗口后重试"
  },
  "en-US": {
    cancel: "Cancel",
    close: "Close",
    home: "Home",
    homeSub: "Pinned internal apps. Tap to open in the remote browser.",
    pinsTitle: "Pinned URLs",
    addPin: "Add URL",
    openRemote: "Web Browser",
    edit: "Edit",
    delete: "Delete",
    save: "Save",
    done: "Done",
    manage: "Manage",
    nameLabel: "Name",
    urlLabel: "URL",
    invalidUrl: "Enter a valid http or https URL",
    emptyPins: "No pinned URLs yet",
    emptyPinsSub: "Pin your internal apps here and tap to open them in the remote browser.",
    confirmDeletePin: "Delete this URL?",
    pinAdded: "Added",
    pinUpdated: "Updated",
    deleted: "Deleted",
    remoteBack: "Back",
    remoteForward: "Forward",
    remoteReload: "Reload",
    remoteGo: "Go",
    remoteUrlPlaceholder: "Enter a URL or LAN address, e.g. http://192.168.1.1",
    remoteKeyboard: "Keyboard",
    remoteSelect: "Select text",
    remoteExternal: "Open externally",
    remoteHome: "Back to remote desktop",
    remoteFullscreen: "Fullscreen",
    remoteTitle: "Web Browser",
    remoteStarting: "Starting Chromium on the NAS…",
    remoteLoading: "Loading page…",
    remoteHint: "Frames are streamed from Chromium on the NAS. Logins, cookies, and downloads stay in the NAS remote profile.",
    remoteGatewayOnly: "The remote browser is only available through the fnOS gateway. Open the app from App Center, or set FNB_REMOTE_ALLOW_TCP=1 for debugging.",
    remoteOffline: "Remote browser connection lost. Retrying…",
    remoteFailed: "Remote browser failed to start or act",
    remoteSelectHint: "Drag to select text, then copy",
    remoteSelectExit: "Exit text selection",
    remoteSelectEmpty: "No text selected",
    remoteCopyTitle: "Copy selected text",
    remoteCopy: "Copy",
    remoteCopyClose: "Close",
    remoteCopied: "Copied",
    remoteCopyFailed: "Copy failed; select the text manually",
    remotePseudoFullscreen: "Element fullscreen is unavailable; using immersive mode",
    remoteFullscreenBlocked: "Fullscreen is blocked in the embedded window",
    remoteFullscreenBlockedBody: "The fnOS embedded window did not grant fullscreen permission. Immersive mode is active; open the remote desktop in a new window for true fullscreen.",
    remoteOpenFullscreenWindow: "Open in a new window",
    remoteExitFullscreen: "Exit fullscreen",
    remoteFullscreenControls: "Fullscreen controls",
    remoteChromeBlocked: "The browser blocked the new window. Allow popups and try again."
  }
};

var currentLang = /^zh/i.test(navigator.language || "zh-CN") ? "zh-CN" : "en-US";

export function t(key, vars) {
  var dict = I18N[currentLang] || I18N["zh-CN"];
  var text = dict[key];
  if (text === undefined) { text = I18N["zh-CN"][key]; }
  if (text === undefined) { text = key; }
  if (vars) {
    Object.keys(vars).forEach(function (name) {
      text = text.split("{" + name + "}").join(String(vars[name]));
    });
  }
  return text;
}
