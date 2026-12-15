/*
 * shelf.js — 书架页逻辑
 * 负责：分馆切换、上传导入、书架渲染、书签总览、设置与备份
 */
(function () {
  'use strict';

  var S = window.LibStore;
  var U = window.LibUI;
  var DB = window.LibDB;

  var KEY_THEME = 'build_my_lib.theme';
  var KEY_VIEW = 'build_my_lib.view';

  var state = {
    libId: '',
    libs: [],
    rows: [],
    keyword: '',
    kind: '',
    tag: '',
    sort: 'recent',
    view: 'grid',
    pendingAttachId: ''
  };

  var el = {
    libSelect: document.getElementById('libSelect'),
    libName: document.getElementById('libName'),
    libDesc: document.getElementById('libDesc'),
    statBooks: document.getElementById('statBooks'),
    statReading: document.getElementById('statReading'),
    statFinished: document.getElementById('statFinished'),
    statBookmarks: document.getElementById('statBookmarks'),
    statPages: document.getElementById('statPages'),
    shelf: document.getElementById('shelf'),
    dropzone: document.getElementById('dropzone'),
    demoBtn: document.getElementById('demoBtn'),
    searchInput: document.getElementById('searchInput'),
    kindSelect: document.getElementById('kindSelect'),
    tagSelect: document.getElementById('tagSelect'),
    sortSelect: document.getElementById('sortSelect'),
    viewToggle: document.getElementById('viewToggle'),
    fileInput: document.getElementById('fileInput'),
    attachInput: document.getElementById('attachInput'),
    backupInput: document.getElementById('backupInput'),
    bookmarkDrawer: document.getElementById('bookmarkDrawer'),
    bookmarkList: document.getElementById('bookmarkList'),
    bookmarkCount: document.getElementById('bookmarkCount'),
    settingsDrawer: document.getElementById('settingsDrawer'),
    drawerMask: document.getElementById('drawerMask'),
    loadingMask: document.getElementById('loadingMask'),
    loadingText: document.getElementById('loadingText'),
    themeBtn: document.getElementById('themeBtn'),
    resumeBtn: document.getElementById('resumeBtn'),
    resumeTitle: document.getElementById('resumeTitle'),
    storageInfo: document.getElementById('storageInfo'),
    setLibName: document.getElementById('setLibName'),
    setLibDesc: document.getElementById('setLibDesc')
  };

  /* ── 主题 ── */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    el.themeBtn.textContent = theme === 'dark' ? '☀' : '☾';
    try { localStorage.setItem(KEY_THEME, theme); } catch (e) {}
  }
  (function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(KEY_THEME); } catch (e) {}
    if (!saved) {
      saved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    applyTheme(saved);
  })();
  el.themeBtn.addEventListener('click', function () {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  /* ── 加载中提示 ── */
  function showLoading(text) {
    el.loadingText.textContent = text || '处理中…';
    el.loadingMask.classList.add('on');
  }
  function hideLoading() { el.loadingMask.classList.remove('on'); }

  /* ── 分馆 ── */
  function renderLibSelect() {
    el.libSelect.innerHTML = '';
    state.libs.forEach(function (lib) {
      var opt = document.createElement('option');
      opt.value = lib.id;
      opt.textContent = lib.name;
      if (lib.id === state.libId) opt.selected = true;
      el.libSelect.appendChild(opt);
    });
  }

  function currentLib() {
    return state.libs.filter(function (l) { return l.id === state.libId; })[0] || null;
  }

  function renderHero() {
    var lib = currentLib();
    el.libName.innerHTML = U.esc(lib ? lib.name : '我的图书馆') + '<span class="dot">。</span>';
    el.libDesc.textContent = (lib && lib.desc) || '把想读的书都放进来，慢慢读。';
    el.setLibName.value = lib ? lib.name : '';
    el.setLibDesc.value = lib ? (lib.desc || '') : '';
  }

  function switchLibrary(id) {
    state.libId = id;
    S.setActiveLibId(id);
    el.libSelect.value = id;
    renderHero();
    loadShelf();
  }

  /* ── 书架数据 ── */
  function loadShelf() {
    return S.listShelf(state.libId).then(function (rows) {
      state.rows = rows;
      renderStats();
      renderTagOptions();
      renderShelf();
      renderBookmarkBadge();
      if (el.bookmarkDrawer.classList.contains('open')) renderBookmarkDrawer();
    });
  }

  function renderStats() {
    var books = state.rows.length;
    var reading = 0, finished = 0, pages = 0;
    var latest = null;
    state.rows.forEach(function (r) {
      if (r.progress) {
        pages += r.progress.page || 0;
        if (r.progress.finished) finished += 1;
        else reading += 1;
        if (r.progress.updatedAt && (!latest || r.progress.updatedAt > latest.progress.updatedAt)) latest = r;
      }
    });
    el.statBooks.textContent = books;
    el.statReading.textContent = reading;
    el.statFinished.textContent = finished;
    el.statPages.textContent = pages;

    if (latest && latest.book.hasFile) {
      el.resumeBtn.hidden = false;
      el.resumeTitle.textContent = latest.book.title + ' · 第 ' + latest.progress.page + ' 页';
      el.resumeBtn.onclick = function () { openReader(latest.book.id); };
    } else {
      el.resumeBtn.hidden = true;
    }
  }

  function renderTagOptions() {
    var tags = {};
    state.rows.forEach(function (r) {
      (r.book.tags || []).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; });
    });
    var names = Object.keys(tags).sort(function (a, b) { return tags[b] - tags[a]; });
    el.tagSelect.innerHTML = '<option value="">全部标签</option>' + names.map(function (t) {
      return '<option value="' + U.esc(t) + '">' + U.esc(t) + '（' + tags[t] + '）</option>';
    }).join('');
    if (state.tag && names.indexOf(state.tag) === -1) state.tag = '';
    el.tagSelect.value = state.tag;
  }

  function filteredRows() {
    var kw = state.keyword.trim().toLowerCase();
    var list = state.rows.filter(function (r) {
      var b = r.book;
      if (state.kind && (b.kind || 'pdf') !== state.kind) return false;
      if (state.tag && (b.tags || []).indexOf(state.tag) === -1) return false;
      if (!kw) return true;
      var hay = [b.title, b.author, (b.tags || []).join(' '), b.fileName].join(' ').toLowerCase();
      return hay.indexOf(kw) !== -1;
    });
    var byRecent = function (a, b) {
      var ta = Math.max(a.progress ? a.progress.updatedAt : 0, a.book.lastOpenedAt || 0, a.book.addedAt || 0);
      var tb = Math.max(b.progress ? b.progress.updatedAt : 0, b.book.lastOpenedAt || 0, b.book.addedAt || 0);
      return tb - ta;
    };
    var sorters = {
      recent: byRecent,
      added: function (a, b) { return (b.book.addedAt || 0) - (a.book.addedAt || 0); },
      progress: function (a, b) { return (b.progress ? b.progress.percent : -1) - (a.progress ? a.progress.percent : -1); },
      title: function (a, b) { return String(a.book.title).localeCompare(String(b.book.title), 'zh-Hans-CN'); }
    };
    return list.sort(sorters[state.sort] || byRecent);
  }

  function badgeOf(row) {
    if (!row.book.hasFile) return { text: '待补传', cls: 'warn' };
    if (row.progress && row.progress.finished) return { text: '已读完', cls: '' };
    if (row.progress) return { text: '在读', cls: '' };
    return { text: '未开始', cls: '' };
  }

  function renderShelf() {
    el.shelf.className = 'shelf ' + (state.view === 'list' ? 'list' : 'grid');
    var list = filteredRows();

    if (!state.rows.length) {
      el.shelf.innerHTML =
        '<div class="empty">' +
        '<h3>书架还是空的</h3>' +
        '<p>上传自己的 PDF、Word、TXT 或 Excel，就能在这里建立起属于你的图书馆。所有数据都留在本机浏览器里，谁也看不到。</p>' +
        '<div class="btn-row">' +
        '<button class="btn primary" data-act="empty-upload">上传文件</button>' +
        '<button class="btn" data-act="empty-demo">先载入示例说明书</button>' +
        '</div></div>';
      return;
    }

    if (!list.length) {
      el.shelf.innerHTML = '<div class="empty"><h3>没有匹配的书</h3><p>换个关键词或标签试试。</p></div>';
      return;
    }

    el.shelf.innerHTML = list.map(function (row) {
      var b = row.book;
      var badge = badgeOf(row);
      var percent = row.progress ? row.progress.percent : 0;
      var kind = b.kind || 'pdf';
      var kindLabel = window.LibFormat ? window.LibFormat.labelOf(kind) : 'PDF';
      var pageLine;
      if (!b.hasFile) {
        pageLine = '缺少原文件';
      } else if (kind === 'pdf') {
        pageLine = row.progress
          ? '第 ' + row.progress.page + ' / ' + row.progress.total + ' 页 · ' + percent + '%'
          : '共 ' + (b.pageCount || 0) + ' 页 · 未开始';
      } else {
        pageLine = row.progress ? '已读 ' + percent + '%' : '未开始';
      }
      var actionText = !b.hasFile ? '补传文件' : (row.progress ? (row.progress.finished ? '重读' : '继续阅读') : '开始阅读');
      var cover = b.cover
        ? '<img src="' + b.cover + '" alt="《' + U.esc(b.title) + '》封面" loading="lazy">'
        : '<div class="cover-fallback" style="--h:' + hueOf(b.title) + '">' + U.esc(b.title.slice(0, 1)) + '</div>';
      var tags = (b.tags || []).slice(0, 3).map(function (t) {
        return '<span class="tag">' + U.esc(t) + '</span>';
      }).join('');

      return '' +
        '<article class="book-card" data-id="' + b.id + '">' +
        '  <div class="cover" data-act="read" role="button" tabindex="0" aria-label="打开《' + U.esc(b.title) + '》">' + cover +
        '<span class="cover-badge ' + badge.cls + '">' + badge.text + '</span>' +
        '<span class="cover-kind">' + U.esc(kindLabel) + '</span></div>' +
        '  <div class="book-body">' +
        '    <h4 class="book-title" title="' + U.esc(b.title) + '">' + U.esc(b.title) + '</h4>' +
        '    <p class="book-author">' + (b.author ? U.esc(b.author) : '未署名') + '</p>' +
        '    <div class="tag-row">' + tags + '</div>' +
        '    <div class="bar"><i style="width:' + percent + '%"></i></div>' +
        '    <div class="book-meta"><span>' + pageLine + '</span><span>' + (row.bookmarkCount ? row.bookmarkCount + ' 书签' : U.fmtSize(b.size)) + '</span></div>' +
        '    <div class="book-actions">' +
        '      <button class="btn primary" data-act="read">' + actionText + '</button>' +
        '      <div class="menu-wrap">' +
        '        <button class="icon-btn more" data-act="menu" aria-label="更多操作">⋯</button>' +
        '        <div class="menu">' +
        '          <button data-act="edit">编辑信息</button>' +
        (b.hasFile ? '' : '<button data-act="attach">补传 PDF</button>') +
        '          <button data-act="bookmarks">查看书签</button>' +
        '          <button data-act="delete" class="danger">从书架移除</button>' +
        '        </div>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '</article>';
    }).join('');
  }

  function hueOf(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
    return h;
  }

  /* ── 书架交互 ── */
  function closeMenus() {
    Array.prototype.forEach.call(document.querySelectorAll('.menu.open'), function (m) {
      m.classList.remove('open');
      m.classList.remove('up');
      var card = m.closest('.book-card');
      if (card) card.classList.remove('menu-open');
    });
  }

  /* 菜单贴着卡片底部，空间不够时向上弹出，避免被视口裁掉 */
  function openMenu(menu, card) {
    closeMenus();
    menu.classList.add('open');
    card.classList.add('menu-open');
    var trigger = menu.parentNode.querySelector('[data-act="menu"]');
    if (!trigger) return;
    var rect = trigger.getBoundingClientRect();
    var need = menu.offsetHeight + 14;
    var below = window.innerHeight - rect.bottom;
    if (below < need && rect.top > need) menu.classList.add('up');
  }

  el.shelf.addEventListener('click', function (e) {
    var actEl = e.target.closest('[data-act]');
    var card = e.target.closest('.book-card');

    if (!actEl) { closeMenus(); return; }
    if (!card) {
      if (actEl.dataset.act === 'empty-upload') el.fileInput.click();
      if (actEl.dataset.act === 'empty-demo') importDemo();
      return;
    }

    var bookId = card.dataset.id;
    var row = state.rows.filter(function (r) { return r.book.id === bookId; })[0];
    if (!row) return;
    var act = actEl.dataset.act;

    if (act === 'menu') {
      var menu = actEl.parentNode.querySelector('.menu');
      var wasOpen = menu.classList.contains('open');
      if (wasOpen) closeMenus();
      else openMenu(menu, card);
      e.stopPropagation();
      return;
    }

    closeMenus();

    if (act === 'read') {
      if (!row.book.hasFile) { pickAttachFile(bookId); return; }
      openReader(bookId);
    } else if (act === 'edit') {
      editBook(row.book);
    } else if (act === 'attach') {
      pickAttachFile(bookId);
    } else if (act === 'bookmarks') {
      openBookmarkDrawer(bookId);
    } else if (act === 'delete') {
      removeBook(row.book);
    }
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.menu-wrap')) closeMenus();
  });

  function openReader(bookId, page) {
    if (window.AppRouter) window.AppRouter.openBook(bookId, page);
    else location.hash = '#/read/' + encodeURIComponent(bookId);
  }

  /* ── 上传 ── */
  function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []).filter(function (f) {
      return window.LibFormat && window.LibFormat.kindOf(f.name);
    });
    if (!files.length) { U.toast('请选择 PDF / Word / TXT / Excel 文件', 'error'); return; }
    showLoading('正在解析 ' + files.length + ' 个文件…');

    var ok = 0, failed = [];
    files.reduce(function (chain, file) {
      return chain.then(function () {
        showLoading('正在解析《' + file.name.replace(/\.pdf$/i, '') + '》…');
        return S.importFile(state.libId, file)
          .then(function () { ok += 1; })
          .catch(function (err) {
            console.error('[import]', file.name, err);
            failed.push(file.name);
          });
      });
    }, Promise.resolve()).then(function () {
      hideLoading();
      return loadShelf();
    }).then(function () {
      if (ok) U.toast('已加入 ' + ok + ' 本书', 'ok');
      if (failed.length) U.toast(failed.length + ' 个文件解析失败：' + failed[0], 'error');
    }).catch(function (err) {
      hideLoading();
      U.toast('导入失败：' + err.message, 'error');
    });
  }

  el.fileInput.addEventListener('change', function () {
    handleFiles(el.fileInput.files);
    el.fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach(function (evt) {
    el.dropzone.addEventListener(evt, function (e) {
      e.preventDefault();
      el.dropzone.classList.add('drag');
    });
  });
  ['dragleave', 'drop'].forEach(function (evt) {
    el.dropzone.addEventListener(evt, function (e) {
      e.preventDefault();
      el.dropzone.classList.remove('drag');
    });
  });
  el.dropzone.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
  });
  el.dropzone.addEventListener('click', function (e) {
    if (e.target.closest('button')) return;
    el.fileInput.click();
  });
  el.dropzone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.fileInput.click(); }
  });
  document.getElementById('uploadBtn').addEventListener('click', function () { el.fileInput.click(); });

  /* 示例说明书：走的是与「上传本地 PDF」完全相同的导入管线 */
  function importDemo() {
    el.demoBtn.disabled = true;
    showLoading('正在载入示例说明书…');
    fetch('docs/build_my_lib-manual.pdf')
      .then(function (res) {
        if (!res.ok) throw new Error('说明书文件不存在（HTTP ' + res.status + '）');
        return res.blob();
      })
      .then(function (blob) {
        var file = new File([blob], 'build_my_lib-manual.pdf', { type: 'application/pdf' });
        return S.importFile(state.libId, file, {
          title: '小馆 · 使用说明书',
          author: 'build_my_lib 项目',
          tags: ['示例', '说明书']
        });
      })
      .then(function () {
        hideLoading();
        el.demoBtn.disabled = false;
        return loadShelf().then(function () {
          U.toast('示例说明书已加入书架，点「开始阅读」试试', 'ok');
        });
      })
      .catch(function (err) {
        hideLoading();
        el.demoBtn.disabled = false;
        U.toast('载入失败：' + err.message, 'error');
      });
  }
  el.demoBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    importDemo();
  });

  /* ── 补传文件 ── */
  function pickAttachFile(bookId) {
    state.pendingAttachId = bookId;
    el.attachInput.click();
  }
  el.attachInput.addEventListener('change', function () {
    var file = el.attachInput.files && el.attachInput.files[0];
    el.attachInput.value = '';
    if (!file || !state.pendingAttachId) return;
    var bookId = state.pendingAttachId;
    state.pendingAttachId = '';
    showLoading('正在读取文件…');
    S.attachFile(bookId, file).then(function () {
      hideLoading();
      U.toast('已补传文件', 'ok');
      return loadShelf();
    }).catch(function (err) {
      hideLoading();
      U.toast('补传失败：' + err.message, 'error');
    });
  });

  /* ── 编辑 / 删除 ── */
  function editBook(book) {
    var body = document.createElement('div');
    body.innerHTML =
      '<div class="field"><label>书名</label><input type="text" id="edTitle"></div>' +
      '<div class="field"><label>作者</label><input type="text" id="edAuthor"></div>' +
      '<div class="field"><label>标签（用逗号分隔）</label><input type="text" id="edTags">' +
      '<div class="hint">标签用于筛选，例如：心理学, 亲密关系</div></div>' +
      '<div class="field"><label>文件</label><div class="hint" id="edFile"></div></div>';
    var m = U.modal({
      title: '编辑书籍信息',
      body: body,
      actions: [
        { text: '取消', kind: 'ghost' },
        {
          text: '保存', kind: 'primary', onClick: function () {
            var title = body.querySelector('#edTitle').value.trim();
            var author = body.querySelector('#edAuthor').value.trim();
            var tags = body.querySelector('#edTags').value.split(/[,，]/).map(function (t) {
              return t.trim();
            }).filter(Boolean);
            if (!title) { U.toast('书名不能为空', 'error'); return false; }
            S.updateBook(book.id, { title: title, author: author, tags: tags }).then(function () {
              U.toast('已保存', 'ok');
              loadShelf();
            });
          }
        }
      ]
    });
    body.querySelector('#edTitle').value = book.title;
    body.querySelector('#edAuthor').value = book.author || '';
    body.querySelector('#edTags').value = (book.tags || []).join(', ');
    var kind = book.kind || 'pdf';
    var desc = kind === 'pdf'
      ? (book.pageCount || 0) + ' 页'
      : kind === 'sheet'
        ? ((book.extra && book.extra.sheets) || 1) + ' 个工作表 · ' + ((book.extra && book.extra.rows) || 0) + ' 行'
        : ((book.extra && book.extra.chars) || 0) + ' 字符';
    body.querySelector('#edFile').textContent =
      (book.fileName || '—') + ' · ' + window.LibFormat.labelOf(kind) + ' · ' + desc + ' · ' + U.fmtSize(book.size);
  }

  function removeBook(book) {
    U.confirm({
      title: '从书架移除',
      desc: '《' + book.title + '》及其书签、阅读进度都会被删除，操作不可撤销。',
      okText: '移除',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      S.removeBook(book.id).then(function () {
        U.toast('已移除');
        return loadShelf();
      });
    });
  }

  /* ── 书签抽屉 ── */
  function openDrawer(drawer) {
    document.querySelectorAll('.drawer.open').forEach(function (d) { d.classList.remove('open'); });
    U.drawer(drawer, true);
  }
  function closeDrawers() {
    document.querySelectorAll('.drawer.open').forEach(function (d) { d.classList.remove('open'); });
    document.body.classList.remove('drawer-open');
  }
  document.querySelectorAll('[data-close-drawer]').forEach(function (btn) {
    btn.addEventListener('click', closeDrawers);
  });
  el.drawerMask.addEventListener('click', closeDrawers);

  function renderBookmarkBadge() {
    var total = state.rows.reduce(function (n, r) { return n + r.bookmarkCount; }, 0);
    el.bookmarkCount.textContent = total ? String(total) : '';
    el.statBookmarks.textContent = total;
  }

  function renderBookmarkDrawer(filterBookId) {
    var rows = filterBookId ? state.rows.filter(function (r) { return r.book.id === filterBookId; }) : state.rows;
    var bookMap = {};
    rows.forEach(function (r) { bookMap[r.book.id] = r.book; });
    S.listAllBookmarks(state.libId).then(function (list) {
      if (filterBookId) list = list.filter(function (bm) { return bm.bookId === filterBookId; });
      if (!list.length) {
        el.bookmarkList.innerHTML = '<div class="drawer-note">还没有书签。在阅读器右侧面板可以随时给当前页加书签。</div>';
        return;
      }
      el.bookmarkList.innerHTML = list.map(function (bm) {
        var book = bookMap[bm.bookId];
        var isPdf = !book || (book.kind || 'pdf') === 'pdf';
        var key = isPdf ? String(bm.page || 1) : Math.round((bm.ratio || 0) * 100) + '%';
        var label = isPdf ? 'P' : '%';
        return '' +
          '<div class="bm-item" data-book="' + bm.bookId + '" data-page="' + (bm.page || 0) + '" data-ratio="' + (bm.ratio || 0) + '">' +
          '  <div class="bm-page"><small>' + label + '</small>' + key + '</div>' +
          '  <div class="bm-main">' +
          '    <div class="bm-title">' + U.esc(book ? book.title : '未知书籍') + '</div>' +
          (bm.note ? '<div class="bm-note">' + U.esc(bm.note) + '</div>' : '') +
          '    <div class="bm-sub">' + U.fmtRelative(bm.createdAt) + '</div>' +
          '  </div>' +
          '  <button class="icon-btn" data-act="del-bm" data-id="' + bm.id + '" aria-label="删除书签">✕</button>' +
          '</div>';
      }).join('');
    });
  }

  el.bookmarkList.addEventListener('click', function (e) {
    var delBtn = e.target.closest('[data-act="del-bm"]');
    if (delBtn) {
      e.stopPropagation();
      S.removeBookmark(delBtn.dataset.id).then(function () {
        var activeId = el.bookmarkDrawer.dataset.filter || '';
        renderBookmarkDrawer(activeId || '');
        renderBookmarkBadge();
        U.toast('书签已删除');
      });
      return;
    }
    var item = e.target.closest('.bm-item');
    if (item) {
      closeDrawers();
      if (item.dataset.page && item.dataset.page !== '0') {
        openReader(item.dataset.book, item.dataset.page);
      } else {
        openReaderAtRatio(item.dataset.book, item.dataset.ratio);
      }
    }
  });

  function openReaderAtRatio(bookId, ratio) {
    if (window.AppRouter) window.AppRouter.openBook(bookId, 0, ratio);
  }

  function openBookmarkDrawer(bookId) {
    el.bookmarkDrawer.dataset.filter = bookId || '';
    el.bookmarkDrawer.querySelector('h3').textContent = bookId ? '书籍书签' : '全部书签';
    renderBookmarkDrawer(bookId || '');
    openDrawer(el.bookmarkDrawer);
  }
  document.getElementById('bookmarkBtn').addEventListener('click', function () { openBookmarkDrawer(''); });

  /* ── 设置 ── */
  document.getElementById('settingsBtn').addEventListener('click', function () {
    openDrawer(el.settingsDrawer);
    DB.stats().then(function (st) {
      el.storageInfo.textContent =
        '书目 ' + (st.books || 0) + ' 条 · 原文 ' + (st.files || 0) + ' 份 · 书签 ' + (st.bookmarks || 0) + ' 个';
      if (navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (est) {
          if (est && est.usage != null) {
            el.storageInfo.innerHTML += '<br>浏览器已用存储：' + U.fmtSize(est.usage);
          }
        });
      }
    });
  });

  document.getElementById('saveLibBtn').addEventListener('click', function () {
    var name = el.setLibName.value.trim();
    if (!name) { U.toast('分馆名称不能为空', 'error'); return; }
    S.updateLibrary(state.libId, { name: name, desc: el.setLibDesc.value.trim() }).then(function (lib) {
      var idx = state.libs.findIndex(function (l) { return l.id === lib.id; });
      if (idx >= 0) state.libs[idx] = lib;
      renderLibSelect();
      renderHero();
      U.toast('分馆信息已更新', 'ok');
    });
  });

  document.getElementById('deleteLibBtn').addEventListener('click', function () {
    var lib = currentLib();
    U.confirm({
      title: '删除分馆',
      desc: '「' + (lib ? lib.name : '') + '」中的所有书籍、书签和进度都会被删除。',
      okText: '删除',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      S.deleteLibrary(state.libId).then(function () {
        return S.ensureLibrary();
      }).then(function (libs) {
        state.libs = libs;
        state.libId = libs[0].id;
        S.setActiveLibId(state.libId);
        renderLibSelect();
        renderHero();
        closeDrawers();
        U.toast('分馆已删除');
        return loadShelf();
      });
    });
  });

  document.getElementById('exportBtn').addEventListener('click', function () {
    S.buildBackup(state.libId).then(function (data) {
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'build_my_lib-backup-' + U.fmtDate(Date.now()) + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      U.toast('备份已导出', 'ok');
    });
  });

  document.getElementById('importBtn').addEventListener('click', function () { el.backupInput.click(); });
  el.backupInput.addEventListener('change', function () {
    var file = el.backupInput.files && el.backupInput.files[0];
    el.backupInput.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      showLoading('正在导入备份…');
      var data;
      try { data = JSON.parse(String(reader.result)); } catch (e) {
        hideLoading();
        U.toast('备份文件格式不正确', 'error');
        return;
      }
      S.applyBackup(data).then(function (stat) {
        hideLoading();
        return S.listLibraries().then(function (libs) {
          state.libs = libs;
          renderLibSelect();
          return loadShelf().then(function () {
            U.toast('导入完成：新增 ' + stat.books + ' 本，合并 ' + stat.merged + ' 本', 'ok');
          });
        });
      }).catch(function (err) {
        hideLoading();
        U.toast('导入失败：' + err.message, 'error');
      });
    };
    reader.readAsText(file);
  });

  document.getElementById('resetBtn').addEventListener('click', function () {
    U.confirm({
      title: '清空全部数据',
      desc: '所有分馆、书籍、书签与阅读进度都会被删除，且无法恢复。建议先导出备份。',
      okText: '确认清空',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      S.resetAll().then(function () {
        return S.ensureLibrary();
      }).then(function (libs) {
        state.libs = libs;
        state.libId = libs[0].id;
        S.setActiveLibId(state.libId);
        renderLibSelect();
        renderHero();
        closeDrawers();
        U.toast('已清空');
        return loadShelf();
      });
    });
  });

  /* 新建分馆 */
  document.getElementById('newLibBtn').addEventListener('click', function () {
    var body = document.createElement('div');
    body.innerHTML =
      '<div class="field"><label>分馆名称</label><input type="text" id="nlName" placeholder="例如：技术书 / 睡前小说" maxlength="30"></div>' +
      '<div class="field"><label>一句话简介（可选）</label><input type="text" id="nlDesc" maxlength="80"></div>';
    U.modal({
      title: '新建分馆',
      body: body,
      actions: [
        { text: '取消', kind: 'ghost' },
        {
          text: '创建', kind: 'primary', onClick: function () {
            var name = body.querySelector('#nlName').value.trim();
            if (!name) { U.toast('请填写分馆名称', 'error'); return false; }
            var desc = body.querySelector('#nlDesc').value.trim();
            S.createLibrary(name, desc).then(function (lib) {
              return S.listLibraries().then(function (libs) {
                state.libs = libs;
                renderLibSelect();
                switchLibrary(lib.id);
                U.toast('分馆已创建', 'ok');
              });
            });
          }
        }
      ]
    });
  });

  /* ── 工具条 ── */
  el.searchInput.addEventListener('input', function () {
    state.keyword = el.searchInput.value;
    renderShelf();
  });
  el.tagSelect.addEventListener('change', function () {
    state.tag = el.tagSelect.value;
    renderShelf();
  });
  if (el.kindSelect) {
    el.kindSelect.addEventListener('change', function () {
      state.kind = el.kindSelect.value;
      renderShelf();
    });
  }
  el.sortSelect.addEventListener('change', function () {
    state.sort = el.sortSelect.value;
    renderShelf();
  });
  el.viewToggle.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-view]');
    if (!btn) return;
    state.view = btn.dataset.view;
    try { localStorage.setItem(KEY_VIEW, state.view); } catch (e) {}
    Array.prototype.forEach.call(el.viewToggle.children, function (b) {
      b.classList.toggle('active', b === btn);
    });
    renderShelf();
  });

  /* ── 供路由调用 ── */
  window.Shelf = {
    refresh: function () {
      return state.libId ? loadShelf() : Promise.resolve();
    }
  };

  /* ── 启动 ── */
  (function boot() {
    try { state.view = localStorage.getItem(KEY_VIEW) || 'grid'; } catch (e) {}
    Array.prototype.forEach.call(el.viewToggle.children, function (b) {
      b.classList.toggle('active', b.dataset.view === state.view);
    });

    S.ensureLibrary().then(function (libs) {
      state.libs = libs;
      var active = S.getActiveLibId();
      var exists = libs.some(function (l) { return l.id === active; });
      state.libId = exists ? active : libs[0].id;
      S.setActiveLibId(state.libId);
      renderLibSelect();
      renderHero();
      return loadShelf();
    }).catch(function (err) {
      console.error(err);
      U.toast('初始化失败：' + err.message, 'error');
    });
  })();
})();
