/* 远程内网浏览器 · 入口：首页（钉住网址）+ 远程浏览器 */
import { t, esc, normalizeUrl, hostOf, avatarStyle, avatarText } from "./core.js";
import { icon, toast, openDialog } from "./ui.js";
import { renderRemote, startRemote, stopRemote } from "./remote.js";

var state = { pins: [] };

function normalizePins(arr) {
  if (!Array.isArray(arr)) { return []; }
  return arr.filter(function (p) { return p && typeof p.url === "string"; })
    .map(function (p) {
      return {
        id: p.id || ("pin-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7)),
        title: String(p.title || hostOf(p.url) || p.url),
        url: p.url,
        createdAt: Number(p.createdAt) || Date.now()
      };
    });
}

function fetchPins() {
  return fetch("api/pins", { cache: "no-store" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { return normalizePins(d && d.pins); })
    .catch(function () { return []; });
}

function savePins() {
  fetch("api/pins", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-FNB-Remote": "1" },
    body: JSON.stringify({ pins: state.pins })
  }).catch(function () { /* 忽略网络错误 */ });
}

function emptyState(iconName, title, sub, actionHTML) {
  return '<div class="empty">' +
    '<span class="empty-icon">' + icon(iconName) + "</span>" +
    '<p class="empty-title">' + esc(title) + "</p>" +
    '<p class="empty-sub">' + esc(sub) + "</p>" +
    (actionHTML || "") +
  "</div>";
}

function renderHome() {
  var host = document.getElementById("view-home");
  if (!host) { return; }

  var tiles = state.pins.map(function (p) {
    return '<div class="tile" role="button" tabindex="0" data-action="open-pin" data-url="' + esc(p.url) + '" title="' + esc(p.url) + '">' +
      '<span class="tile-avatar" style="' + avatarStyle(hostOf(p.url) || p.title) + '">' + esc(avatarText(p.title, p.url)) + "</span>" +
      '<span class="tile-body">' +
        '<span class="tile-name">' + esc(p.title) + "</span>" +
        '<span class="tile-host" title="' + esc(p.url) + '">' + esc(hostOf(p.url)) + "</span>" +
      "</span>" +
      '<span class="tile-actions">' +
        '<button class="row-action" type="button" data-action="edit-pin" data-id="' + esc(p.id) + '" aria-label="' + esc(t("edit")) + '" title="' + esc(t("edit")) + '">' + icon("edit") + "</button>" +
        '<button class="row-action danger" type="button" data-action="delete-pin" data-id="' + esc(p.id) + '" aria-label="' + esc(t("delete")) + '" title="' + esc(t("delete")) + '">' + icon("trash") + "</button>" +
      "</span>" +
    "</div>";
  }).join("");

  var addTile = '<button class="tile-add" type="button" data-action="add-pin">' + icon("plus") + "<span>" + esc(t("addPin")) + "</span></button>";

  var body = state.pins.length ?
    '<section class="section" style="margin-top:16px">' +
      '<div class="section-head"><h2 class="section-title">' + esc(t("pinsTitle")) + '</h2><span class="badge">' + state.pins.length + "</span></div>" +
      '<div class="tiles">' + tiles + addTile + "</div>" +
    "</section>" :
    emptyState("star", t("emptyPins"), t("emptyPinsSub"),
      '<button class="btn btn-primary btn-sm" type="button" data-action="add-pin">' + icon("plus") + esc(t("addPin")) + "</button>");

  host.innerHTML =
    '<div class="page-head">' +
      "<div>" +
        '<h1 class="page-title">' + esc(t("home")) + "</h1>" +
        '<p class="page-sub">' + esc(t("homeSub")) + "</p>" +
      "</div>" +
      '<div class="page-actions">' +
        '<button class="btn btn-primary" type="button" data-action="open-remote">' + icon("globe") + esc(t("openRemote")) + "</button>" +
        '<button class="btn btn-ghost" type="button" data-action="add-pin">' + icon("plus") + esc(t("addPin")) + "</button>" +
      "</div>" +
    "</div>" + body;
}

function pinDialog(existing) {
  return new Promise(function (resolve) {
    var editing = !!existing;
    var name = editing ? existing.title : "";
    var url = editing ? existing.url : "";
    var body =
      '<form novalidate>' +
        '<div class="form-field">' +
          '<label for="pin-title">' + esc(t("nameLabel")) + "</label>" +
          '<input class="input" id="pin-title" type="text" maxlength="60" value="' + esc(name) + '">' +
        "</div>" +
        '<div class="form-field">' +
          '<label for="pin-url">' + esc(t("urlLabel")) + "</label>" +
          '<input class="input" id="pin-url" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(url) + '" placeholder="http://192.168.1.111:8080">' +
        "</div>" +
        '<p class="form-error" data-error role="alert"></p>' +
      "</form>";
    var foot =
      '<button class="btn btn-ghost" type="button" data-act="cancel">' + esc(t("cancel")) + "</button>" +
      '<button class="btn btn-primary" type="button" data-act="save">' + esc(t("save")) + "</button>";

    openDialog({
      title: editing ? t("edit") : t("addPin"),
      body: body,
      foot: foot,
      onMount: function (dialog, close) {
        var titleInput = dialog.querySelector("#pin-title");
        var urlInput = dialog.querySelector("#pin-url");
        var errorBox = dialog.querySelector("[data-error]");
        function submit() {
          var norm = normalizeUrl(urlInput.value);
          if (!norm) {
            errorBox.textContent = t("invalidUrl");
            urlInput.focus();
            return;
          }
          close({ title: titleInput.value.trim() || hostOf(norm), url: norm });
        }
        dialog.querySelector("form").addEventListener("submit", function (event) {
          event.preventDefault();
          submit();
        });
        dialog.addEventListener("click", function (event) {
          var btn = event.target.closest("[data-act]");
          if (!btn) { return; }
          if (btn.getAttribute("data-act") === "save") { submit(); }
          else { close(null); }
        });
        setTimeout(function () {
          if (url) { urlInput.focus(); urlInput.select(); }
          else { urlInput.focus(); }
        }, 60);
      },
      onClose: function (result) {
        resolve(result && result.url ? result : null);
      }
    });
  });
}

function confirmDeletePin(pin) {
  return new Promise(function (resolve) {
    openDialog({
      title: t("delete"),
      body: '<p class="page-sub">' + esc(t("confirmDeletePin")) + "</p>",
      foot:
        '<button class="btn btn-ghost" type="button" data-act="cancel">' + esc(t("cancel")) + "</button>" +
        '<button class="btn btn-danger" type="button" data-act="ok">' + esc(t("delete")) + "</button>",
      onMount: function (dialog, close) {
        dialog.addEventListener("click", function (event) {
          var btn = event.target.closest("[data-act]");
          if (!btn) { return; }
          close(btn.getAttribute("data-act") === "ok");
        });
      },
      onClose: function (ok) { resolve(ok === true); }
    });
  });
}

function addPin() {
  pinDialog(null).then(function (item) {
    if (!item) { return; }
    state.pins.unshift({ id: "pin-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7), title: item.title, url: item.url, createdAt: Date.now() });
    savePins();
    toast(t("pinAdded"), "ok");
    renderHome();
  });
}

function editPin(id) {
  var pin = null;
  for (var i = 0; i < state.pins.length; i++) {
    if (state.pins[i].id === id) { pin = state.pins[i]; break; }
  }
  if (!pin) { return; }
  pinDialog(pin).then(function (item) {
    if (!item) { return; }
    pin.title = item.title;
    pin.url = item.url;
    savePins();
    toast(t("pinUpdated"), "ok");
    renderHome();
  });
}

function deletePin(id) {
  var pin = null;
  for (var i = 0; i < state.pins.length; i++) {
    if (state.pins[i].id === id) { pin = state.pins[i]; break; }
  }
  if (!pin) { return; }
  confirmDeletePin(pin).then(function (ok) {
    if (!ok) { return; }
    state.pins = state.pins.filter(function (item) { return item.id !== id; });
    savePins();
    toast(t("deleted"), "ok");
    renderHome();
  });
}

function showView(name) {
  var home = document.getElementById("view-home");
  var remote = document.getElementById("view-remote");
  if (name === "remote") {
    remote.innerHTML = renderRemote();
    home.hidden = true;
    remote.hidden = false;
    document.body.setAttribute("data-view", "remote");
    startRemote();
  } else {
    remote.hidden = true;
    home.hidden = false;
    document.body.setAttribute("data-view", "home");
    stopRemote();
    renderHome();
  }
}

function openPin(url) {
  try { sessionStorage.setItem("fnb.remote.pending", url); } catch (err) { /* 忽略 */ }
  showView("remote");
}

function openRemoteBlank() {
  try { sessionStorage.removeItem("fnb.remote.pending"); } catch (err) { /* 忽略 */ }
  showView("remote");
}

function currentHash() {
  var h = String(location.hash || "").replace(/^#\/?/, "");
  return h === "remote" ? "remote" : "home";
}

function bindEvents() {
  document.addEventListener("click", function (event) {
    var target = event.target.closest("[data-action]");
    if (!target) { return; }
    var action = target.getAttribute("data-action");
    var url = target.getAttribute("data-url");
    var id = target.getAttribute("data-id");
    if (action === "open-pin" && url) { openPin(url); return; }
    if (action === "add-pin") { addPin(); return; }
    if (action === "edit-pin") { editPin(id); return; }
    if (action === "delete-pin") { deletePin(id); return; }
    if (action === "open-remote") { openRemoteBlank(); return; }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" && event.key !== " ") { return; }
    if (event.target.closest("button")) { return; }
    var target = event.target.closest('[data-action="open-pin"]');
    if (target && target.getAttribute("role") === "button") {
      event.preventDefault();
      openPin(target.getAttribute("data-url"));
    }
  });

  window.addEventListener("fnb:go-home", function () {
    showView("home");
  });

  window.addEventListener("hashchange", function () {
    showView(currentHash());
  });
}

function checkFileOpen() {
  try {
    var path = new URLSearchParams(window.location.search || "").get("path");
    if (!path) { return false; }
    var fileUrl = "file://" + (path.charAt(0) === "/" ? "" : "/") + path;
    sessionStorage.setItem("fnb.remote.pending", fileUrl);
    return true;
  } catch (err) {
    return false;
  }
}

function migrateLegacyPins(serverPins) {
  if (serverPins.length > 0) { return serverPins; }
  try {
    var raw = localStorage.getItem("fnb.pins.v1");
    if (!raw) { return serverPins; }
    var legacy = normalizePins(JSON.parse(raw));
    localStorage.removeItem("fnb.pins.v1");
    if (legacy.length > 0) {
      state.pins = legacy;
      savePins();
      return legacy;
    }
  } catch (err) { /* 忽略 */ }
  return serverPins;
}

async function init() {
  bindEvents();
  state.pins = migrateLegacyPins(await fetchPins());
  if (checkFileOpen()) {
    showView("remote");
  } else {
    showView(currentHash());
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
