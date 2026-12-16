/* ui.js — 基础 DOM 与浮层工具 */
(function (global) {
  'use strict';

  var U = {};

  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };
  U.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  U.el = function (tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };

  U.toast = function (msg, kind) {
    var root = U.$('#toastRoot');
    var t = U.el('div', 'toast' + (kind === 'err' ? ' err' : ''), U.esc(msg));
    root.appendChild(t);
    setTimeout(function () {
      t.style.transition = 'opacity .3s';
      t.style.opacity = '0';
      setTimeout(function () { t.remove(); }, 320);
    }, 2200);
  };

  var modalSeq = 0;

  /* opts: {title, body, actions:[{text, kind, onClick}], wide} */
  U.modal = function (opts) {
    var root = U.$('#modalRoot');
    var id = 'modal-' + (++modalSeq);
    var mask = U.el('div', 'modal-mask');
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    var box = U.el('div', 'modal');
    var head = U.el('div', 'modal-head', '<h4>' + U.esc(opts.title || '') + '</h4>');
    var closeBtn = U.el('button', 'icon-btn', '✕');
    closeBtn.setAttribute('aria-label', '关闭');
    head.appendChild(closeBtn);

    var body = U.el('div', 'modal-body');
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);

    var foot = U.el('div', 'modal-foot');
    var api = { close: close, mask: mask, body: body };

    function close() {
      mask.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) {
      if (e.key === 'Escape') { close(); }
    }

    (opts.actions || [{ text: '知道了', kind: 'primary' }]).forEach(function (a) {
      var b = U.el('button', 'btn ' + (a.kind || ''), U.esc(a.text));
      b.type = 'button';
      b.addEventListener('click', function () {
        var keep = false;
        if (typeof a.onClick === 'function') keep = a.onClick(api) === false;
        if (!keep) close();
      });
      foot.appendChild(b);
    });

    closeBtn.addEventListener('click', close);
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    document.addEventListener('keydown', onKey);

    box.appendChild(head);
    box.appendChild(body);
    if (foot.children.length) box.appendChild(foot);
    mask.appendChild(box);
    root.appendChild(mask);
    var first = box.querySelector('input, select, button.btn');
    if (first) setTimeout(function () { first.focus(); }, 30);
    return api;
  };

  U.confirm = function (opts) {
    return new Promise(function (resolve) {
      U.modal({
        title: opts.title || '请确认',
        body: '<p>' + U.esc(opts.desc || '') + '</p>',
        actions: [
          { text: opts.cancelText || '取消', kind: 'ghost', onClick: function () { resolve(false); } },
          {
            text: opts.okText || '确定', kind: opts.danger ? 'danger' : 'primary',
            onClick: function () { resolve(true); }
          }
        ]
      });
    });
  };

  /* 单个可复用抽屉 */
  var drawerEl = null, drawerMask = null;

  U.drawer = function (opts) {
    if (!drawerEl) {
      drawerMask = U.el('div', 'drawer-mask');
      drawerEl = U.el('aside', 'drawer');
      drawerMask.addEventListener('click', U.closeDrawer);
      document.body.appendChild(drawerMask);
      document.body.appendChild(drawerEl);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && drawerEl.classList.contains('open')) U.closeDrawer();
      });
    }
    drawerEl.innerHTML =
      '<div class="drawer-head"><h3>' + U.esc(opts.title || '') + '</h3>' +
      '<button class="icon-btn" id="drawerClose" aria-label="关闭">✕</button></div>' +
      '<div class="drawer-body"></div>';
    var body = drawerEl.querySelector('.drawer-body');
    if (typeof opts.content === 'string') body.innerHTML = opts.content;
    else if (opts.content) body.appendChild(opts.content);
    drawerEl.querySelector('#drawerClose').addEventListener('click', U.closeDrawer);
    drawerMask.classList.add('open');
    requestAnimationFrame(function () { drawerEl.classList.add('open'); });
    if (typeof opts.onMount === 'function') opts.onMount(body);
    return body;
  };

  U.closeDrawer = function () {
    if (!drawerEl) return;
    drawerEl.classList.remove('open');
    drawerMask.classList.remove('open');
  };

  global.U = U;
})(window);
