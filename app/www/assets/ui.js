/* 远程内网浏览器 · 精简界面组件：图标、提示与对话框 */
import { esc, t } from "./core.js";

export function icon(name, cls) {
  return '<svg class="ico ' + (cls || "") + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
}

function dismissToast(node) {
  if (!node || !node.parentNode) { return; }
  node.style.opacity = "0";
  node.style.transform = "translateY(6px)";
  setTimeout(function () {
    if (node.parentNode) { node.parentNode.removeChild(node); }
  }, 220);
}

export function toast(message, kind) {
  var host = document.getElementById("toast-host");
  if (!host) { return; }
  var nodes = Array.prototype.slice.call(host.children);
  var last = nodes[nodes.length - 1];
  if (last && last.getAttribute("data-msg") === String(message)) {
    clearTimeout(last._timer);
    last._timer = setTimeout(function () { dismissToast(last); }, 3200);
    return;
  }
  if (host.children.length >= 3) {
    host.removeChild(host.firstElementChild);
  }
  var node = document.createElement("div");
  node.className = "toast toast-" + (kind || "ok");
  node.setAttribute("data-msg", String(message));
  node.innerHTML = icon(kind === "bad" ? "alert" : (kind === "warn" ? "info" : "check")) +
    "<span>" + esc(message) + "</span>";
  host.appendChild(node);
  node._timer = setTimeout(function () { dismissToast(node); }, 3200);
}

export function openDialog(options) {
  var host = document.getElementById("dialog-host");
  var dialog = document.createElement("dialog");
  dialog.className = "sheet";
  var title = options.title || "";
  var body = options.body || "";
  var foot = options.foot || "";
  dialog.innerHTML =
    '<div class="sheet-card">' +
      '<div class="sheet-head">' +
        '<h2 class="sheet-title">' + esc(title) + "</h2>" +
        '<button class="icon-btn" type="button" data-close aria-label="' + esc(t("close")) + '">' + icon("close") + "</button>" +
      "</div>" +
      '<div class="sheet-body">' + body + "</div>" +
      (foot ? '<div class="sheet-foot">' + foot + "</div>" : "") +
    "</div>";
  host.appendChild(dialog);

  function close(result) {
    if (dialog.open) { dialog.close(); }
    if (typeof options.onClose === "function") { options.onClose(result); }
  }

  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) { close(); }
    var closer = event.target.closest("[data-close]");
    if (closer) { close(); }
  });
  dialog.addEventListener("close", function () {
    if (dialog.parentNode) { dialog.parentNode.removeChild(dialog); }
  });
  dialog.addEventListener("cancel", function (event) {
    event.preventDefault();
    close();
  });

  dialog.showModal();
  if (typeof options.onMount === "function") { options.onMount(dialog, close); }
  var first = dialog.querySelector("input, select, textarea, button:not([data-close])");
  if (first && first.tagName !== "BUTTON") {
    setTimeout(function () { first.focus(); }, 40);
  }
  return { dialog: dialog, close: close };
}
