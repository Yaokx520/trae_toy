/*
 * app.js — 视图路由
 * 书架与阅读器现在是同一个页面里的两个视图，用 URL hash 切换：
 *   #/            书架
 *   #/read/<id>   阅读器（可带 /p/<page> 指定起始页）
 * 这样无论用 file:// 、localhost 还是任意代理地址打开，阅读器与书架都共用
 * 同一个站点来源，也就共用同一个 IndexedDB，不会再出现「找不到这本书」。
 */
(function (global) {
  'use strict';

  var lastView = null;
  var currentId = '';

  function parseHash() {
    var raw = String(global.location.hash || '').replace(/^#\/?/, '');
    if (!raw) return { view: 'shelf' };
    var parts = raw.split('/');
    if (parts[0] === 'read' && parts[1]) {
      var page = 0;
      var ratio = 0;
      if (parts[2] === 'p') page = parseInt(parts[3], 10) || 0;
      if (parts[2] === 'r') ratio = parseFloat(parts[3]) || 0;
      var id = parts[1];
      try { id = decodeURIComponent(id); } catch (e) { /* 保留原串 */ }
      return { view: 'read', id: id, page: page, ratio: ratio };
    }
    return { view: 'shelf' };
  }

  function route() {
    var r = parseHash();
    var shelfView = document.getElementById('shelfView');
    var readerView = document.getElementById('readerView');
    if (!shelfView || !readerView) return;

    if (r.view === 'read') {
      shelfView.hidden = true;
      readerView.hidden = false;
      document.body.classList.add('reading');
      if (lastView !== 'read' || currentId !== r.id) {
        currentId = r.id;
        if (global.Reader) global.Reader.open(r.id, r.page, r.ratio);
      }
    } else {
      readerView.hidden = true;
      shelfView.hidden = false;
      document.body.classList.remove('reading');
      if (lastView === 'read') {
        if (global.Reader) global.Reader.close();
        currentId = '';
      }
      if (global.Shelf && global.Shelf.refresh) global.Shelf.refresh();
    }
    lastView = r.view;
    global.scrollTo(0, 0);
  }

  function goShelf() {
    if (parseHash().view === 'read') {
      global.location.hash = '#/';
    } else {
      route();
    }
  }

  function openBook(id, page, ratio) {
    var hash = '#/read/' + encodeURIComponent(id);
    if (page) hash += '/p/' + page;
    else if (ratio) hash += '/r/' + ratio;
    global.location.hash = hash;
  }

  global.AppRouter = { route: route, goShelf: goShelf, openBook: openBook };

  global.addEventListener('hashchange', route);

  /* 兼容旧链接：index.html?book=xxx */
  var m = global.location.search.match(/[?&]book=([^&]+)/);
  if (m) {
    global.history.replaceState(null, '', global.location.pathname + '#/read/' + m[1]);
  }

  route();
})(window);
