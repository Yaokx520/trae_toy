/*
 * reader.js — 阅读器（同页路由，不再跨页面跳转）
 * PDF 走分页渲染；Word / 文本 / 表格走文档流 + 滚动进度
 */
(function (global) {
  'use strict';

  var S = global.LibStore;
  var U = global.LibUI;
  var F = global.LibFormat;

  var el = {};
  var bound = false;

  var state = {
    book: null,
    kind: '',
    doc: null,
    total: 0,
    page: 1,
    zoom: 1,
    ratio: 0,
    renderTask: null,
    saveTimer: null,
    flowBound: false,
    open: false
  };

  function cacheEls() {
    if (el.view) return;
    el.view = document.getElementById('readerView');
    el.backBtn = document.getElementById('backBtn');
    el.rTitle = document.getElementById('rTitle');
    el.rAuthor = document.getElementById('rAuthor');
    el.stage = document.getElementById('stage');
    el.stageMsg = document.getElementById('stageMsg');
    el.canvasWrap = document.getElementById('canvasWrap');
    el.canvas = document.getElementById('canvas');
    el.flowWrap = document.getElementById('flowWrap');
    el.zoomIn = document.getElementById('zoomIn');
    el.zoomOut = document.getElementById('zoomOut');
    el.zoomLabel = document.getElementById('zoomLabel');
    el.fitBtn = document.getElementById('fitBtn');
    el.bmBtn = document.getElementById('bmBtn');
    el.bmCount = document.getElementById('bmCount');
    el.side = document.getElementById('side');
    el.sideBtn = document.getElementById('sideBtn');
    el.sideClose = document.getElementById('sideClose');
    el.bmNote = document.getElementById('bmNote');
    el.bmAdd = document.getElementById('bmAdd');
    el.bmList = document.getElementById('bmList');
    el.prevBtn = document.getElementById('prevBtn');
    el.nextBtn = document.getElementById('nextBtn');
    el.pageInput = document.getElementById('pageInput');
    el.pageTotal = document.getElementById('pageTotal');
    el.progFill = document.getElementById('progFill');
    el.progPct = document.getElementById('progPct');
    el.foot = el.pageInput.closest('.reader-foot');
  }

  /* ── 提示 ── */
  function showMessage(title, detail) {
    el.stageMsg.className = 'reader-empty';
    el.stageMsg.innerHTML =
      '<h2>' + U.esc(title) + '</h2>' +
      '<p>' + U.esc(detail || '') + '</p>' +
      '<p><button class="btn primary" type="button" id="msgBack">返回书架</button></p>';
    var btn = document.getElementById('msgBack');
    if (btn) btn.onclick = function () { global.AppRouter.goShelf(); };
    el.stageMsg.hidden = false;
    el.canvasWrap.hidden = true;
    el.flowWrap.hidden = true;
  }

  function showSpinner() {
    el.stageMsg.className = 'spinner';
    el.stageMsg.textContent = '';
    el.stageMsg.hidden = false;
  }

  function clearStage() {
    el.stageMsg.hidden = true;
    el.stageMsg.className = '';
    el.stageMsg.textContent = '';
  }

  /* ── 打开一本书 ── */
  function open(bookId, startPage, startRatio) {
    cacheEls();
    bindEvents();
    reset();
    state.open = true;

    return S.getBook(bookId).then(function (book) {
      if (!book) {
        showMessage('找不到这本书', '书架数据可能已被清理，或当前页面与书架不在同一个浏览器存储里。');
        return null;
      }
      state.book = book;
      state.kind = book.kind || 'pdf';
      el.rTitle.textContent = book.title;
      el.rAuthor.textContent = book.author || '';
      document.title = book.title + ' · 小馆';

      return S.getFile(bookId).then(function (blob) {
        if (!blob) {
          showMessage('这本书缺少文件', '可以在书架卡片上点「补传文件」重新选择。');
          return null;
        }
        if (state.kind === 'pdf') return openPdf(blob, startPage);
        return openFlow(blob, startRatio);
      });
    }).catch(function (err) {
      console.error('[reader]', err);
      showMessage('无法打开这本书', err.message || String(err));
    });
  }

  function openPdf(blob, startPage) {
    el.flowWrap.hidden = true;
    el.canvasWrap.hidden = true;
    showSpinner();
    return global.LibPDF.open(blob).then(function (doc) {
      state.doc = doc;
      state.total = doc.numPages;
      el.pageInput.hidden = false;
      el.pageTotal.hidden = false;
      el.prevBtn.hidden = false;
      el.nextBtn.hidden = false;
      el.zoomIn.hidden = false;
      el.zoomOut.hidden = false;
      el.zoomLabel.hidden = false;
      el.fitBtn.hidden = false;
      return S.getProgress(state.book.id).then(function (progress) {
        var start = startPage || (progress && progress.mode !== 'scroll' ? progress.page : 1) || 1;
        renderPage(Math.min(state.total, Math.max(1, start)));
        renderBookmarks();
      });
    });
  }

  function openFlow(blob, startRatio) {
    el.canvasWrap.hidden = true;
    el.flowWrap.hidden = true;
    showSpinner();
    el.pageInput.hidden = true;
    el.pageTotal.hidden = true;
    el.prevBtn.hidden = true;
    el.nextBtn.hidden = true;
    el.zoomIn.hidden = true;
    el.zoomOut.hidden = true;
    el.zoomLabel.hidden = true;
    el.fitBtn.hidden = true;

    return F.render(el.flowWrap, state.kind, blob).then(function () {
      clearStage();
      el.flowWrap.hidden = false;
      el.stage.scrollTop = 0;
      if (!state.flowBound) {
        el.stage.addEventListener('scroll', onFlowScroll, { passive: true });
        state.flowBound = true;
      }
      return S.getProgress(state.book.id).then(function (progress) {
        var target = startRatio;
        if (target == null) target = progress && progress.mode === 'scroll' ? progress.ratio : 0;
        requestAnimationFrame(function () {
          var max = el.stage.scrollHeight - el.stage.clientHeight;
          el.stage.scrollTop = Math.max(0, max * (target || 0));
          onFlowScroll();
        });
        renderBookmarks();
      });
    });
  }

  /* ── PDF 分页渲染 ── */
  function renderPage(pageNo) {
    if (!state.doc) return;
    var target = Math.min(state.total, Math.max(1, pageNo));
    state.page = target;
    syncPdfUI();
    scheduleSave();

    var stageWidth = Math.max(320, el.stage.clientWidth - 32);

    state.doc.getPage(target).then(function (page) {
      var base = page.getViewport({ scale: 1 });
      var fitScale = Math.min(3, Math.max(0.25, stageWidth / base.width));
      var vp = page.getViewport({ scale: fitScale * state.zoom });
      var dpr = Math.min(2, global.devicePixelRatio || 1);

      el.canvas.width = Math.floor(vp.width * dpr);
      el.canvas.height = Math.floor(vp.height * dpr);
      el.canvas.style.width = Math.floor(vp.width) + 'px';
      el.canvas.style.height = Math.floor(vp.height) + 'px';
      el.canvasWrap.hidden = false;
      clearStage();

      if (state.renderTask) {
        try { state.renderTask.cancel(); } catch (e) {}
      }
      var ctx = el.canvas.getContext('2d');
      state.renderTask = page.render({
        canvasContext: ctx,
        viewport: vp,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null
      });
      return state.renderTask.promise;
    }).then(function () {
      state.renderTask = null;
    }).catch(function (err) {
      if (err && err.name === 'RenderingCancelledException') return;
      console.error('[reader]', err);
      U.toast('这一页渲染失败：' + err.message, 'error');
    });
  }

  function syncPdfUI() {
    var pct = state.total ? Math.round((state.page / state.total) * 100) : 0;
    el.pageInput.value = state.page;
    el.pageTotal.textContent = '/ ' + state.total;
    el.progFill.style.width = pct + '%';
    el.progPct.textContent = pct + '%';
    el.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
    el.prevBtn.disabled = state.page <= 1;
    el.nextBtn.disabled = state.page >= state.total;
    el.bmNote.placeholder = '给第 ' + state.page + ' 页写个备注（可选）';
  }

  /* ── 文档流滚动 ── */
  function onFlowScroll() {
    var max = el.stage.scrollHeight - el.stage.clientHeight;
    state.ratio = max > 0 ? Math.min(1, Math.max(0, el.stage.scrollTop / max)) : 0;
    var pct = Math.round(state.ratio * 100);
    el.progFill.style.width = pct + '%';
    el.progPct.textContent = pct + '%';
    el.bmNote.placeholder = '给当前位置（' + pct + '%）写个备注（可选）';
    scheduleSave();
  }

  /* ── 进度保存 ── */
  function scheduleSave() {
    if (!state.book) return;
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(flushSave, 450);
  }

  function flushSave() {
    clearTimeout(state.saveTimer);
    if (!state.book || !state.open) return;
    var payload = state.kind === 'pdf'
      ? { mode: 'page', page: state.page, total: state.total }
      : { mode: 'scroll', ratio: state.ratio };
    S.saveProgress(state.book.id, payload).catch(function (err) {
      console.warn('[progress]', err);
    });
  }

  /* ── 书签 ── */
  function bookmarkKey() {
    return state.kind === 'pdf' ? String(state.page) : Math.round(state.ratio * 100) + '%';
  }

  function renderBookmarks() {
    if (!state.book) return;
    S.listBookmarks(state.book.id).then(function (list) {
      el.bmCount.textContent = list.length ? String(list.length) : '';
      if (!list.length) {
        el.bmList.innerHTML = '<div class="drawer-note">还没有书签。翻到想记住的位置，在上面的输入框写点什么，再点「添加」。</div>';
        return;
      }
      el.bmList.innerHTML = list.map(function (bm) {
        var key = bm.page && state.kind === 'pdf'
          ? String(bm.page)
          : (Math.round((bm.ratio || 0) * 100) + '%');
        var label = state.kind === 'pdf' ? 'P' : '%';
        return '' +
          '<div class="bm-item" data-page="' + (bm.page || 0) + '" data-ratio="' + (bm.ratio || 0) + '">' +
          '  <div class="bm-page"><small>' + label + '</small>' + key + '</div>' +
          '  <div class="bm-main">' +
          '    <div class="bm-title">' + (bm.note ? U.esc(bm.note) : '第 ' + key + (state.kind === 'pdf' ? ' 页' : ' 处')) + '</div>' +
          '    <div class="bm-sub">' + U.fmtRelative(bm.createdAt) + '</div>' +
          '  </div>' +
          '  <button class="icon-btn" data-del="' + bm.id + '" aria-label="删除书签">✕</button>' +
          '</div>';
      }).join('');
    });
  }

  function addBookmark() {
    if (!state.book) return;
    var note = el.bmNote.value.trim();
    var page = state.kind === 'pdf' ? state.page : 0;
    var ratio = state.kind === 'pdf'
      ? (state.total ? state.page / state.total : 0)
      : state.ratio;
    S.addBookmark(state.book.id, page, note, ratio).then(function () {
      el.bmNote.value = '';
      renderBookmarks();
      U.toast('已添加书签：' + bookmarkKey(), 'ok');
    });
  }

  function jumpToBookmark(item) {
    if (state.kind === 'pdf') {
      renderPage(parseInt(item.dataset.page, 10) || 1);
      return;
    }
    var ratio = parseFloat(item.dataset.ratio) || 0;
    var max = el.stage.scrollHeight - el.stage.clientHeight;
    el.stage.scrollTop = Math.max(0, max * ratio);
    onFlowScroll();
  }

  /* ── 控件 ── */
  function toggleSide(next) {
    var open = typeof next === 'boolean' ? next : !el.side.classList.contains('open');
    el.side.classList.toggle('open', open);
  }

  function setZoom(next) {
    state.zoom = Math.min(3, Math.max(0.5, Math.round(next * 100) / 100));
    renderPage(state.page);
  }

  function bindEvents() {
    if (bound) return;
    bound = true;

    el.backBtn.addEventListener('click', function () { global.AppRouter.goShelf(); });
    el.sideBtn.addEventListener('click', function () { toggleSide(); });
    el.bmBtn.addEventListener('click', function () { toggleSide(); });
    el.sideClose.addEventListener('click', function () { toggleSide(false); });

    el.prevBtn.addEventListener('click', function () { renderPage(state.page - 1); });
    el.nextBtn.addEventListener('click', function () { renderPage(state.page + 1); });

    el.pageInput.addEventListener('change', function () {
      var n = parseInt(el.pageInput.value, 10);
      if (!n || n < 1) { el.pageInput.value = state.page; return; }
      renderPage(n);
    });
    el.pageInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); el.pageInput.blur(); }
    });

    el.zoomIn.addEventListener('click', function () { setZoom(state.zoom * 1.15); });
    el.zoomOut.addEventListener('click', function () { setZoom(state.zoom / 1.15); });
    el.fitBtn.addEventListener('click', function () { setZoom(1); });

    el.bmAdd.addEventListener('click', addBookmark);
    el.bmNote.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); addBookmark(); }
    });

    el.bmList.addEventListener('click', function (e) {
      var delBtn = e.target.closest('[data-del]');
      if (delBtn) {
        e.stopPropagation();
        S.removeBookmark(delBtn.dataset.del).then(function () {
          renderBookmarks();
          U.toast('书签已删除');
        });
        return;
      }
      var item = e.target.closest('.bm-item');
      if (item) jumpToBookmark(item);
    });

    document.addEventListener('keydown', function (e) {
      if (!state.open) return;
      var tag = (e.target.tagName || '').toLowerCase();
      var typing = tag === 'input' || tag === 'textarea';
      if (e.key === 'Escape') {
        if (el.side.classList.contains('open')) { toggleSide(false); return; }
        if (typing) { e.target.blur(); return; }
        global.AppRouter.goShelf();
        return;
      }
      if (typing) return;
      if (state.kind !== 'pdf') {
        if (e.key === 'b') addBookmark();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        renderPage(state.page + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        renderPage(state.page - 1);
      } else if (e.key === 'Home') {
        renderPage(1);
      } else if (e.key === 'End') {
        renderPage(state.total);
      } else if (e.key === '+' || e.key === '=') {
        setZoom(state.zoom * 1.15);
      } else if (e.key === '-') {
        setZoom(state.zoom / 1.15);
      } else if (e.key.toLowerCase() === 'b') {
        addBookmark();
      }
    });

    var resizeTimer = null;
    global.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (!state.open) return;
        if (state.kind === 'pdf' && state.doc) renderPage(state.page);
        else onFlowScroll();
      }, 220);
    });

    global.addEventListener('pagehide', flushSave);
  }

  /* ── 复位 / 关闭 ── */
  function reset() {
    flushSave();
    state.book = null;
    state.kind = '';
    state.total = 0;
    state.page = 1;
    state.zoom = 1;
    state.ratio = 0;
    state.renderTask = null;
    if (state.doc) {
      try { state.doc.destroy(); } catch (e) {}
      state.doc = null;
    }
    el.canvasWrap.hidden = true;
    el.flowWrap.hidden = true;
    el.flowWrap.innerHTML = '';
    el.stage.scrollTop = 0;
    el.side.classList.remove('open');
    el.bmList.innerHTML = '';
    el.bmNote.value = '';
    el.bmCount.textContent = '';
    el.progFill.style.width = '0%';
    el.progPct.textContent = '0%';
    el.stageMsg.hidden = true;
  }

  function close() {
    if (!state.open) return;
    flushSave();
    state.open = false;
    reset();
    document.title = '小馆 · 我的在线图书馆';
  }

  global.Reader = {
    open: open,
    close: close,
    isOpen: function () { return state.open; },
    reloadBookmarks: renderBookmarks
  };
})(window);
