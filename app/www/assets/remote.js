/* 飞牛浏览器 · 内置远程浏览器（NAS 上的 Chromium + CDP 画面/输入转发） */
import { t, esc, clamp } from "./core.js";
import { icon } from "./ui.js";

var alive = false;
var seq = 0;
var timer = 0;
var controller = null;
var state = {
  width: 1280,
  height: 800,
  url: ""
};
var pendingUrl = "";
var viewportBound = false;
var selectMode = false;
var selecting = false;
var selectionStart = null;
var selectionClientStart = null;

function el(id) {
  return document.getElementById(id);
}

function jsonPost(path, body) {
  return fetch(path, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-FNB-Remote": "1" },
    body: JSON.stringify(body || {})
  }).then(function (response) {
    return response.json().then(function (data) {
      data.__status = response.status;
      return data;
    });
  });
}

function frameRequest(since, signal) {
  return fetch("api/remote/frame?since=" + since, {
    cache: "no-store",
    signal: signal,
    headers: { "X-FNB-Remote": "1" }
  }).then(function (response) {
    return response.json().then(function (data) {
      data.__status = response.status;
      return data;
    });
  });
}

function syncViewportHeight() {
  var vv = window.visualViewport;
  var height = vv ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty("--vvh", height + "px");
  var open = !!(vv && vv.height < window.innerHeight - 120);
  document.body.classList.toggle("keyboard-open", open);
}

function bindViewportHeight() {
  if (viewportBound) { return; }
  viewportBound = true;
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewportHeight);
    window.visualViewport.addEventListener("scroll", syncViewportHeight);
  }
  window.addEventListener("resize", syncViewportHeight);
  window.addEventListener("resize", syncRemoteViewport);
  syncViewportHeight();
}

function showPlaceholder(text, isError) {
  var box = el("remote-placeholder");
  if (!box) { return; }
  if (!text) { box.hidden = true; return; }
  box.hidden = false;
  box.className = "remote-placeholder" + (isError ? " is-error" : "");
  box.innerHTML = (isError ? icon("alert") : '<span class="spinner"></span>') + "<p>" + esc(text) + "</p>";
}

function setStatus(text) {
  var box = el("remote-status");
  if (!box) { return; }
  box.textContent = text || "";
  box.hidden = !text;
}

function mapPoint(event) {
  var img = el("remote-screen");
  if (!img) { return { x: 0, y: 0 }; }
  var rect = img.getBoundingClientRect();
  var vw = state.width || 1280;
  var vh = state.height || 800;
  var scale = Math.min(rect.width / vw, rect.height / vh);
  var left = rect.left + (rect.width - vw * scale) / 2;
  var top = rect.top + (rect.height - vh * scale) / 2;
  return {
    x: clamp((event.clientX - left) / scale, 0, vw - 1),
    y: clamp((event.clientY - top) / scale, 0, vh - 1)
  };
}

function sendKey(key, code, keyCode) {
  jsonPost("api/remote/key", { key: key, code: code || key, keyCode: keyCode || 0, type: "keyDown" }).catch(function () {});
  jsonPost("api/remote/key", { key: key, code: code || key, keyCode: keyCode || 0, type: "keyUp" }).catch(function () {});
}

var viewportTimer = 0;
var lastViewport = { width: 1280, height: 800 };
var keyboardActive = false;

function applyRemoteViewport() {
  if (!alive) { return; }
  if (keyboardActive || document.body.classList.contains("keyboard-open")) { return; }
  var stage = el("remote-stage");
  if (!stage) { return; }
  var sw = stage.clientWidth;
  var sh = stage.clientHeight;
  if (!(sw > 0 && sh > 0)) { return; }
  // 跟随窗口自动调整，但保持最小 1280 宽，避免内网管理页在窄屏变成移动布局。
  var vw = Math.round(Math.min(1920, Math.max(1280, sw)));
  var vh = Math.round(sh * (vw / sw));
  vh = Math.max(200, Math.min(3000, vh));
  if (Math.abs(vw - lastViewport.width) < 8 && Math.abs(vh - lastViewport.height) < 8) { return; }
  lastViewport = { width: vw, height: vh };
  state.width = vw;
  state.height = vh;
  jsonPost("api/remote/resize", { width: vw, height: vh, mobile: false }).catch(function () {});
}

function syncRemoteViewport() {
  clearTimeout(viewportTimer);
  viewportTimer = setTimeout(applyRemoteViewport, 220);
}

function releaseKeyboard() {
  if (!keyboardActive) { return; }
  keyboardActive = false;
  setTimeout(syncRemoteViewport, 350);
}

function blurKeyboard() {
  var kb = el("remote-keyboard");
  if (kb && document.activeElement === kb) { kb.blur(); }
  releaseKeyboard();
}

function blurLocalInputs() {
  var active = document.activeElement;
  if (active && (active.id === "remote-url" || active.id === "remote-keyboard")) {
    active.blur();
    releaseKeyboard();
  }
}

function moveCursorDot(clientX, clientY) {
  var dot = el("remote-cursor");
  var stage = el("remote-stage");
  if (!dot || !stage) { return; }
  var rect = stage.getBoundingClientRect();
  dot.style.left = (clientX - rect.left) + "px";
  dot.style.top = (clientY - rect.top) + "px";
  dot.hidden = false;
}

function hideCursorDot() {
  var dot = el("remote-cursor");
  if (dot) { dot.hidden = true; }
}

function updateSelectButtons() {
  var buttons = document.querySelectorAll('[data-action="remote-select"]');
  for (var i = 0; i < buttons.length; i += 1) {
    buttons[i].classList.toggle("is-active", selectMode);
    buttons[i].title = selectMode ? t("remoteSelectExit") : t("remoteSelect");
  }
}

function clearSelectionBox() {
  var box = el("remote-select-box");
  if (box) { box.hidden = true; }
  selecting = false;
  selectionStart = null;
  selectionClientStart = null;
}

function setSelectMode(active) {
  selectMode = !!active;
  var stage = el("remote-stage");
  if (stage) { stage.classList.toggle("is-selecting", selectMode); }
  updateSelectButtons();
  if (selectMode) {
    blurKeyboard();
    setStatus(t("remoteSelectHint"));
  } else {
    clearSelectionBox();
    setStatus("");
  }
}

function toggleSelectMode() {
  setSelectMode(!selectMode);
}

function updateSelectionBox(clientX, clientY) {
  var stage = el("remote-stage");
  var box = el("remote-select-box");
  if (!stage || !box || !selectionClientStart) { return; }
  var rect = stage.getBoundingClientRect();
  var x1 = Math.max(rect.left, Math.min(selectionClientStart.x, rect.right));
  var y1 = Math.max(rect.top, Math.min(selectionClientStart.y, rect.bottom));
  var x2 = Math.max(rect.left, Math.min(clientX, rect.right));
  var y2 = Math.max(rect.top, Math.min(clientY, rect.bottom));
  box.hidden = false;
  box.style.left = (Math.min(x1, x2) - rect.left) + "px";
  box.style.top = (Math.min(y1, y2) - rect.top) + "px";
  box.style.width = Math.max(2, Math.abs(x2 - x1)) + "px";
  box.style.height = Math.max(2, Math.abs(y2 - y1)) + "px";
}

function showCopyPanel(text) {
  var panel = el("remote-copy-panel");
  var area = el("remote-copy-text");
  var status = el("remote-copy-status");
  if (!panel || !area) { return; }
  area.value = text || "";
  if (status) { status.textContent = ""; }
  panel.hidden = false;
  setSelectMode(false);
}

function closeCopyPanel() {
  var panel = el("remote-copy-panel");
  if (panel) { panel.hidden = true; }
}

function copySelection() {
  var area = el("remote-copy-text");
  var status = el("remote-copy-status");
  var button = document.querySelector('[data-action="remote-copy-apply"]');
  if (!area) { return; }
  var text = area.value || "";
  if (!text) { if (status) { status.textContent = t("remoteSelectEmpty"); } return; }
  function done() {
    if (status) { status.textContent = t("remoteCopied"); }
    if (button) {
      var old = button.textContent;
      button.textContent = t("remoteCopied");
      setTimeout(function () { button.textContent = old; }, 1500);
    }
  }
  function fallback() {
    try {
      area.focus();
      area.select();
      document.execCommand("copy");
      done();
    } catch (err) {
      if (status) { status.textContent = t("remoteCopyFailed"); }
    }
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(fallback);
  } else {
    fallback();
  }
}

function checkRemoteFocus() {
  if (!alive) { return; }
  jsonPost("api/remote/focus", {}).then(function (data) {
    if (!alive) { return; }
    if (data.editable) { focusKeyboard(); } else { blurKeyboard(); }
  }).catch(function () {});
}

function focusKeyboard() {
  var kb = el("remote-keyboard");
  if (!kb) { return; }
  keyboardActive = true;
  kb.focus({ preventScroll: true });
  setTimeout(function () {
    var stage = el("remote-stage");
    if (stage) { stage.scrollIntoView({ block: "nearest" }); }
    syncViewportHeight();
  }, 180);
}

function bindControls() {
  var view = el("view-remote");
  if (!view) { return; }
  var img = el("remote-screen");
  var kb = el("remote-keyboard");
  var url = el("remote-url");
  var go = view.querySelector('[data-action="remote-go"]');
  var back = view.querySelector('[data-action="remote-back"]');
  var forward = view.querySelector('[data-action="remote-forward"]');
  var reload = view.querySelector('[data-action="remote-reload"]');
  var external = view.querySelector('[data-action="remote-external"]');
  var home = view.querySelector('[data-action="remote-home"]');
  var appHome = view.querySelector('[data-action="app-home"]');
  var keyboard = view.querySelector('[data-action="remote-keyboard"]');
  var selectBtn = view.querySelector('[data-action="remote-select"]');
  var copyApply = view.querySelector('[data-action="remote-copy-apply"]');
  var copyClose = view.querySelector('[data-action="remote-copy-close"]');

  function navigate() {
    if (!url) { return; }
    var value = url.value.trim();
    if (!value) { return; }
    setStatus(t("remoteLoading"));
    jsonPost("api/remote/navigate", { url: value }).then(function (data) {
      if (data.status === "error") {
        alive = false;
        clearTimeout(timer);
        timer = 0;
        showPlaceholder(data.error || t("remoteFailed"), true);
        setStatus("");
      }
    }).catch(function () { setStatus(t("remoteFailed")); });
  }

  if (go) { go.addEventListener("click", navigate); }
  if (url) {
    url.addEventListener("keydown", function (event) {
      if (event.key === "Enter") { event.preventDefault(); navigate(); }
    });
  }
  if (back) { back.addEventListener("click", function () { jsonPost("api/remote/back", {}).catch(function () {}); }); }
  if (forward) { forward.addEventListener("click", function () { jsonPost("api/remote/forward", {}).catch(function () {}); }); }
  if (reload) { reload.addEventListener("click", function () { jsonPost("api/remote/reload", {}).catch(function () {}); }); }
  if (external) {
    external.addEventListener("click", function () {
      var target = (state.url || (url ? url.value : "") || "").trim();
      if (!target) { return; }
      window.open(target, "_blank", "noopener,noreferrer");
    });
  }
  if (home) { home.addEventListener("click", function () { jsonPost("api/remote/home", {}).catch(function () {}); }); }
  if (appHome) { appHome.addEventListener("click", function () { window.dispatchEvent(new CustomEvent("fnb:go-home")); }); }
  if (selectBtn) { selectBtn.addEventListener("click", toggleSelectMode); }
  if (copyApply) { copyApply.addEventListener("click", copySelection); }
  if (copyClose) { copyClose.addEventListener("click", closeCopyPanel); }
  if (keyboard) { keyboard.addEventListener("click", focusKeyboard); }
  if (url) {
    url.addEventListener("focus", function () {
      keyboardActive = true;
      setTimeout(function () {
        var stage = el("remote-stage");
        if (stage) { stage.scrollIntoView({ block: "nearest" }); }
        syncViewportHeight();
      }, 150);
    });
    url.addEventListener("blur", function () {
      releaseKeyboard();
    });
  }
  if (kb) {
    kb.addEventListener("focus", function () {
      setTimeout(function () {
        var stage = el("remote-stage");
        if (stage) { stage.scrollIntoView({ block: "nearest" }); }
        syncViewportHeight();
      }, 150);
    });
  }
  if (!img) { return; }

  var dragStart = null;
  var dragged = false;

  img.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    blurLocalInputs();
    if (selectMode) {
      selecting = true;
      selectionStart = mapPoint(event);
      selectionClientStart = { x: event.clientX, y: event.clientY };
      updateSelectionBox(event.clientX, event.clientY);
      try { img.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      return;
    }
    dragStart = { x: event.clientX, y: event.clientY };
    dragged = false;
    moveCursorDot(event.clientX, event.clientY);
    try { img.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
  });
  img.addEventListener("pointermove", function (event) {
    moveCursorDot(event.clientX, event.clientY);
    if (selecting) {
      event.preventDefault();
      updateSelectionBox(event.clientX, event.clientY);
      return;
    }
    if (!dragStart) { return; }
    var dx = event.clientX - dragStart.x;
    var dy = event.clientY - dragStart.y;
    if (Math.abs(dx) + Math.abs(dy) < 10) { return; }
    if (!dragged) { blurKeyboard(); }
    dragged = true;
    var point = mapPoint(event);
    jsonPost("api/remote/scroll", {
      x: point.x,
      y: point.y,
      deltaX: -dx * 1.6,
      deltaY: -dy * 1.6
    }).catch(function () {});
    dragStart = { x: event.clientX, y: event.clientY };
  });
  img.addEventListener("pointerup", function (event) {
    event.preventDefault();
    if (selecting) {
      var end = mapPoint(event);
      var start = selectionStart;
      clearSelectionBox();
      if (!start) { return; }
      jsonPost("api/remote/select", {
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y
      }).then(function (data) {
        if (data && data.text) {
          showCopyPanel(data.text);
        } else {
          setStatus(t("remoteSelectEmpty"));
        }
      }).catch(function () {
        setStatus(t("remoteSelectEmpty"));
      });
      return;
    }
    dragStart = null;
    if (dragged) { dragged = false; return; }
    var point = mapPoint(event);
    jsonPost("api/remote/click", { x: point.x, y: point.y, button: "left" }).then(function () {
      setTimeout(checkRemoteFocus, 180);
    }).catch(function () {});
  });
  img.addEventListener("pointercancel", function () {
    clearSelectionBox();
    dragStart = null;
    dragged = false;
    hideCursorDot();
  });
  img.addEventListener("pointerleave", function () {
    hideCursorDot();
  });
  img.addEventListener("wheel", function (event) {
    event.preventDefault();
    blurLocalInputs();
    var point = mapPoint(event);
    jsonPost("api/remote/scroll", {
      x: point.x,
      y: point.y,
      deltaX: event.deltaX,
      deltaY: event.deltaY
    }).catch(function () {});
  }, { passive: false });

  if (kb) {
    kb.addEventListener("input", function () {
      var value = kb.value;
      kb.value = "";
      if (value) { jsonPost("api/remote/text", { text: value }).catch(function () {}); }
    });
    kb.addEventListener("keydown", function (event) {
      var special = {
        Enter: 13, Backspace: 8, Tab: 9, Escape: 27, Delete: 46,
        ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
        Home: 36, End: 35, PageUp: 33, PageDown: 34
      };
      if (special[event.key]) {
        event.preventDefault();
        sendKey(event.key, event.code, special[event.key]);
      }
    });
  }
}

function poll() {
  if (!alive) { return; }
  controller = new AbortController();
  frameRequest(seq, controller.signal).then(function (data) {
    if (!alive) { return; }
    if (data.__status === 403 || data.error === "gateway_only") {
      showPlaceholder(t("remoteGatewayOnly"), true);
      setStatus("");
      alive = false;
      return;
    }
    if (data.width) { state.width = data.width; }
    if (data.height) { state.height = data.height; }
    if (data.seq) { seq = data.seq; }
    if (data.url) {
      state.url = data.url;
      var input = el("remote-url");
      if (input && document.activeElement !== input) { input.value = data.url; }
    }
    if (data.data) {
      var img = el("remote-screen");
      if (img) {
        img.src = "data:image/jpeg;base64," + data.data;
        img.hidden = false;
        showPlaceholder("");
      }
    }
    if (data.status === "starting") {
      showPlaceholder(t("remoteStarting"));
      setStatus(t("remoteStarting"));
    } else if (data.status === "error") {
      showPlaceholder(data.error || t("remoteFailed"), true);
      setStatus("");
      alive = false;
      return;
    } else if (data.status === "ready") {
      if (data.data) { setStatus(data.loading ? t("remoteLoading") : ""); }
      else { showPlaceholder(t("remoteLoading")); }
      if (pendingUrl) {
        var target = pendingUrl;
        pendingUrl = "";
        var input = el("remote-url");
        if (input) { input.value = target; }
        setStatus(t("remoteLoading"));
        jsonPost("api/remote/navigate", { url: target }).then(function (data) {
          if (data && data.status === "error") {
            alive = false;
            clearTimeout(timer);
            timer = 0;
            showPlaceholder(data.error || t("remoteFailed"), true);
            setStatus("");
          }
        }).catch(function () {});
      }
    }
    timer = setTimeout(poll, data.data ? 40 : 140);
  }).catch(function (err) {
    if (!alive || (err && err.name === "AbortError")) { return; }
    showPlaceholder(t("remoteOffline"), true);
    setStatus("");
    timer = setTimeout(poll, 1600);
  });
}

export function renderRemote(ctx) {
  return '' +
    '<div class="remote-page">' +
      '<div class="remote-toolbar">' +
        '<div class="remote-nav">' +
          '<button class="icon-btn" type="button" data-action="app-home" title="' + esc(t("home")) + '">' + icon("star-fill", "ico-fill") + "</button>" +
          '<button class="icon-btn" type="button" data-action="remote-back" title="' + esc(t("remoteBack")) + '">' + icon("back") + "</button>" +
          '<button class="icon-btn" type="button" data-action="remote-forward" title="' + esc(t("remoteForward")) + '">' + icon("forward") + "</button>" +
          '<button class="icon-btn" type="button" data-action="remote-reload" title="' + esc(t("remoteReload")) + '">' + icon("refresh") + "</button>" +
        "</div>" +
        '<div class="remote-address">' +
          '<input class="input remote-url" id="remote-url" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(t("remoteUrlPlaceholder")) + '">' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="remote-go">' + esc(t("remoteGo")) + "</button>" +
        "</div>" +
      "</div>" +
      '<div class="remote-stage" id="remote-stage">' +
        '<img id="remote-screen" class="remote-screen" alt="' + esc(t("remoteTitle")) + '" draggable="false" hidden>' +
        '<div class="remote-placeholder" id="remote-placeholder"><span class="spinner"></span><p>' + esc(t("remoteStarting")) + "</p></div>" +
        '<div class="remote-status" id="remote-status" hidden></div>' +
        '<div class="remote-cursor" id="remote-cursor" hidden></div>' +
        '<div class="remote-select-box" id="remote-select-box" hidden></div>' +
        '<div class="remote-copy-panel" id="remote-copy-panel" hidden>' +
          '<div class="remote-copy-card">' +
            '<h3>' + esc(t("remoteCopyTitle")) + '</h3>' +
            '<textarea id="remote-copy-text" readonly spellcheck="false"></textarea>' +
            '<p class="remote-copy-status" id="remote-copy-status"></p>' +
            '<div class="remote-copy-actions">' +
              '<button class="btn btn-primary btn-sm" type="button" data-action="remote-copy-apply">' + esc(t("remoteCopy")) + "</button>" +
              '<button class="btn btn-ghost btn-sm" type="button" data-action="remote-copy-close">' + esc(t("remoteCopyClose")) + "</button>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>" +
      '<textarea id="remote-keyboard" class="remote-keyboard" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="' + esc(t("remoteKeyboard")) + '"></textarea>' +
      '<p class="remote-hint">' + esc(t("remoteHint")) + "</p>" +
    "</div>";
}

export function startRemote() {
  stopRemote();
  var img = el("remote-screen");
  if (!img) { return; }
  alive = true;
  seq = 0;
  state.width = 1280;
  state.height = 800;
  state.url = "";
  pendingUrl = "";
  try {
    pendingUrl = sessionStorage.getItem("fnb.remote.pending") || "";
    if (pendingUrl) { sessionStorage.removeItem("fnb.remote.pending"); }
  } catch (err) { pendingUrl = ""; }
  var input = el("remote-url");
  if (input && pendingUrl) { input.value = pendingUrl; }
  bindViewportHeight();
  syncViewportHeight();
  bindControls();
  syncRemoteViewport();
  poll();
}

export function stopRemote() {
  alive = false;
  clearTimeout(timer);
  timer = 0;
  keyboardActive = false;
  document.body.classList.remove("keyboard-open");
  selectMode = false;
  selecting = false;
  selectionStart = null;
  selectionClientStart = null;
  var selectBox = el("remote-select-box");
  if (selectBox) { selectBox.hidden = true; }
  var copyPanel = el("remote-copy-panel");
  if (copyPanel) { copyPanel.hidden = true; }
  var stageEl = el("remote-stage");
  if (stageEl) { stageEl.classList.remove("is-selecting"); }
  if (controller) {
    try { controller.abort(); } catch (err) { /* ignore */ }
    controller = null;
  }
}
