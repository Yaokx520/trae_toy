/*
 * ui.js — 通用 UI 组件：提示条、确认框、弹层、抽屉、格式化
 */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtSize(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
    return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }

  function fmtDate(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    var p = function (x) { return x < 10 ? '0' + x : String(x); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function fmtRelative(ts) {
    if (!ts) return '';
    var diff = Date.now() - ts;
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    if (diff < 7 * 24 * 60 * 60 * 1000) return Math.floor(diff / 86400000) + ' 天前';
    return fmtDate(ts);
  }

  var toastHost = null;
  function toast(message, type) {
    if (!toastHost) {
      toastHost = document.createElement('div');
      toastHost.className = 'toast-host';
      document.body.appendChild(toastHost);
    }
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    toastHost.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('in'); });
    setTimeout(function () {
      el.classList.remove('in');
      setTimeout(function () { el.remove(); }, 260);
    }, 2600);
  }

  /**
   * 打开弹层
   * @param {{title:string, body:string|Node, actions:Array<{text:string,kind?:string,onClick?:Function,close?:boolean}>}} opts
   */
  function modal(opts) {
    var mask = document.createElement('div');
    mask.className = 'modal-mask';
    var box = document.createElement('div');
    box.className = 'modal';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');

    var head = document.createElement('div');
    head.className = 'modal-head';
    head.innerHTML = '<h3>' + esc(opts.title || '') + '</h3>';

    var closeBtn = document.createElement('button');
    closeBtn.className = 'icon-btn';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.textContent = '✕';
    head.appendChild(closeBtn);

    var body = document.createElement('div');
    body.className = 'modal-body';
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);

    var foot = document.createElement('div');
    foot.className = 'modal-foot';

    function close() {
      mask.classList.remove('open');
      setTimeout(function () { mask.remove(); }, 180);
    }

    (opts.actions || []).forEach(function (a) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ' + (a.kind || '');
      btn.textContent = a.text;
      btn.addEventListener('click', function () {
        var keep = a.onClick ? a.onClick(box) : undefined;
        if (a.close !== false && keep !== false) close();
      });
      foot.appendChild(btn);
    });

    closeBtn.addEventListener('click', close);
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    document.addEventListener('keydown', function onKey(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); }
    });

    box.appendChild(head);
    box.appendChild(body);
    if (foot.children.length) box.appendChild(foot);
    mask.appendChild(box);
    document.body.appendChild(mask);
    requestAnimationFrame(function () { mask.classList.add('open'); });

    return { el: box, close: close };
  }

  function confirm(opts) {
    return new Promise(function (resolve) {
      var settled = false;
      var m = modal({
        title: opts.title || '请确认',
        body: '<p class="modal-text">' + esc(opts.desc || '') + '</p>',
        actions: [
          { text: opts.cancelText || '取消', kind: 'ghost', onClick: function () { settled = true; resolve(false); } },
          {
            text: opts.okText || '确定',
            kind: opts.danger ? 'danger' : 'primary',
            onClick: function () { settled = true; resolve(true); }
          }
        ]
      });
      var observer = new MutationObserver(function () {
        if (!document.body.contains(m.el)) {
          observer.disconnect();
          if (!settled) resolve(false);
        }
      });
      observer.observe(document.body, { childList: true });
    });
  }

  function drawer(el, open) {
    if (!el) return;
    el.classList.toggle('open', !!open);
    document.body.classList.toggle('drawer-open', !!open);
  }

  global.LibUI = {
    esc: esc,
    fmtSize: fmtSize,
    fmtDate: fmtDate,
    fmtRelative: fmtRelative,
    toast: toast,
    modal: modal,
    confirm: confirm,
    drawer: drawer
  };
})(window);
