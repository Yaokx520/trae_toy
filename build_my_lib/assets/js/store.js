/*
 * store.js — 业务层
 * 对页面暴露「分馆 / 书目 / 书签 / 进度 / 备份」的语义化接口，
 * 页面不需要知道 IndexedDB 表结构。
 */
(function (global) {
  'use strict';

  var DB = global.LibDB;
  var ACTIVE_KEY = 'build_my_lib.activeLib';
  var DEFAULT_LIB = { name: '我的图书馆', desc: '把想读的书都放进来，慢慢读。' };

  function uuid() {
    if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
    return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  /* ── 工具：从文件名猜书名与作者 ── */
  function guessFromName(fileName) {
    var t = String(fileName || '').replace(/\.pdf$/i, '');
    t = t.replace(/【[^】]*】/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
    var m = t.match(/^《([^》]+)》\s*(.*)$/);
    if (m) {
      return { title: m[1].trim(), author: (m[2] || '').replace(/^[（(]|[）)]$/g, '').trim() };
    }
    return { title: t || '未命名文档', author: '' };
  }

  /* ── 分馆 ── */
  function listLibraries() {
    return DB.getAll('libraries').then(function (list) {
      return list.sort(function (a, b) { return a.createdAt - b.createdAt; });
    });
  }

  function ensureLibrary() {
    return listLibraries().then(function (libs) {
      if (libs.length) return libs;
      var now = Date.now();
      var lib = { id: uuid(), name: DEFAULT_LIB.name, desc: DEFAULT_LIB.desc, createdAt: now, updatedAt: now };
      return DB.put('libraries', lib).then(function () { return [lib]; });
    });
  }

  function createLibrary(name, desc) {
    var now = Date.now();
    var lib = {
      id: uuid(),
      name: String(name || '').trim() || '未命名分馆',
      desc: String(desc || '').trim(),
      createdAt: now,
      updatedAt: now
    };
    return DB.put('libraries', lib).then(function () { return lib; });
  }

  function updateLibrary(id, patch) {
    return DB.get('libraries', id).then(function (lib) {
      if (!lib) throw new Error('分馆不存在');
      Object.keys(patch).forEach(function (k) { lib[k] = patch[k]; });
      lib.updatedAt = Date.now();
      return DB.put('libraries', lib).then(function () { return lib; });
    });
  }

  function deleteLibrary(id) {
    return DB.getAllByIndex('books', 'libId', id).then(function (books) {
      return books.reduce(function (chain, b) {
        return chain.then(function () { return removeBook(b.id); });
      }, Promise.resolve());
    }).then(function () {
      return DB.delete('libraries', id);
    });
  }

  function getActiveLibId() {
    try { return localStorage.getItem(ACTIVE_KEY) || ''; } catch (e) { return ''; }
  }

  function setActiveLibId(id) {
    try { localStorage.setItem(ACTIVE_KEY, id); } catch (e) { /* 隐私模式下忽略 */ }
  }

  /* ── 书目 ── */
  function getBook(id) { return DB.get('books', id); }

  function listBooks(libId) {
    return DB.getAllByIndex('books', 'libId', libId).then(function (books) {
      return books.sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); });
    });
  }

  /** 书架视图数据：书目 + 进度 + 书签数 */
  function listShelf(libId) {
    return Promise.all([listBooks(libId), DB.getAll('progress'), DB.getAll('bookmarks')])
      .then(function (res) {
        var books = res[0], progressList = res[1], bookmarkList = res[2];
        var progressMap = {};
        progressList.forEach(function (p) { progressMap[p.bookId] = p; });
        var bmMap = {};
        bookmarkList.forEach(function (bm) { bmMap[bm.bookId] = (bmMap[bm.bookId] || 0) + 1; });
        return books.map(function (b) {
          return {
            book: b,
            progress: progressMap[b.id] || null,
            bookmarkCount: bmMap[b.id] || 0
          };
        });
      });
  }

  /** 导入一个本地文件（PDF / Word / 文本 / 表格）——核心上传流程 */
  function importFile(libId, file, overrides) {
    overrides = overrides || {};
    return global.LibFormat.inspect(file).then(function (info) {
      var guess = guessFromName(file.name);
      var title = String(overrides.title || '').trim() || info.metaTitle || guess.title;
      var author = String(overrides.author || '').trim() || info.metaAuthor || guess.author;
      var extMatch = String(file.name).match(/\.([A-Za-z0-9]+)$/);
      var now = Date.now();
      var book = {
        id: uuid(),
        libId: libId,
        title: title,
        author: author,
        tags: overrides.tags || [],
        kind: info.kind,
        ext: extMatch ? extMatch[1].toLowerCase() : '',
        pageCount: info.pageCount || 0,
        size: file.size,
        fileName: file.name,
        addedAt: now,
        lastOpenedAt: 0,
        cover: info.cover || '',
        extra: info.extra || {},
        hasFile: true
      };
      return DB.put('books', book)
        .then(function () { return DB.put('files', { bookId: book.id, blob: file }); })
        .then(function () { return book; });
    });
  }

  /** 为「缺文件」的书补传文件 */
  function attachFile(bookId, file) {
    return global.LibFormat.inspect(file).then(function (info) {
      return DB.get('books', bookId).then(function (book) {
        if (!book) throw new Error('书目不存在');
        var extMatch = String(file.name).match(/\.([A-Za-z0-9]+)$/);
        book.hasFile = true;
        book.kind = info.kind;
        book.ext = extMatch ? extMatch[1].toLowerCase() : '';
        book.pageCount = info.pageCount || 0;
        book.size = file.size;
        book.fileName = file.name;
        book.extra = info.extra || {};
        if (!book.cover) book.cover = info.cover || '';
        return DB.put('books', book)
          .then(function () { return DB.put('files', { bookId: bookId, blob: file }); })
          .then(function () { return book; });
      });
    });
  }

  function getFile(bookId) {
    return DB.get('files', bookId).then(function (rec) { return rec ? rec.blob : null; });
  }

  function updateBook(id, patch) {
    return DB.get('books', id).then(function (book) {
      if (!book) throw new Error('书目不存在');
      Object.keys(patch).forEach(function (k) { book[k] = patch[k]; });
      return DB.put('books', book).then(function () { return book; });
    });
  }

  function removeBook(id) {
    return DB.delete('files', id)
      .then(function () { return DB.deleteByIndex('bookmarks', 'bookId', id); })
      .then(function () { return DB.delete('progress', id); })
      .then(function () { return DB.delete('books', id); });
  }

  /* ── 书签 ── */
  function listBookmarks(bookId) {
    return DB.getAllByIndex('bookmarks', 'bookId', bookId).then(function (list) {
      return list.sort(function (a, b) { return a.page - b.page || a.createdAt - b.createdAt; });
    });
  }

  function listAllBookmarks(libId) {
    return Promise.all([DB.getAll('bookmarks'), listBooks(libId)]).then(function (res) {
      var bookMap = {};
      res[1].forEach(function (b) { bookMap[b.id] = b; });
      return res[0]
        .filter(function (bm) { return !!bookMap[bm.bookId]; })
        .map(function (bm) { bm.book = bookMap[bm.bookId]; return bm; })
        .sort(function (a, b) { return b.createdAt - a.createdAt; });
    });
  }

  function addBookmark(bookId, page, note, ratio) {
    var bm = {
      id: uuid(),
      bookId: bookId,
      page: Number(page) || 0,
      ratio: Number(ratio) || 0,
      note: String(note || '').trim(),
      createdAt: Date.now()
    };
    return DB.put('bookmarks', bm).then(function () { return bm; });
  }

  function removeBookmark(id) { return DB.delete('bookmarks', id); }

  /* ── 进度 ── */
  function getProgress(bookId) { return DB.get('progress', bookId); }

  /**
   * 保存阅读进度
   * 翻页型（PDF）：{ mode:'page', page, total }
   * 滚动型（Word / 文本 / 表格）：{ mode:'scroll', ratio }
   */
  function saveProgress(bookId, payload) {
    payload = payload || {};
    var rec = {
      bookId: bookId,
      mode: payload.mode === 'scroll' ? 'scroll' : 'page',
      page: 0,
      total: 0,
      ratio: 0,
      percent: 0,
      updatedAt: Date.now(),
      finished: false
    };

    if (rec.mode === 'page') {
      var total = Math.max(1, Number(payload.total) || 1);
      var page = Math.min(total, Math.max(1, Number(payload.page) || 1));
      rec.page = page;
      rec.total = total;
      rec.percent = Math.round((page / total) * 100);
      rec.finished = page >= total;
    } else {
      var ratio = Math.min(1, Math.max(0, Number(payload.ratio) || 0));
      rec.ratio = Math.round(ratio * 1000) / 1000;
      rec.percent = Math.round(ratio * 100);
      rec.finished = rec.percent >= 99;
    }

    return DB.put('progress', rec)
      .then(function () { return getBook(bookId); })
      .then(function (book) {
        if (book) {
          book.lastOpenedAt = rec.updatedAt;
          return DB.put('books', book);
        }
      })
      .then(function () { return rec; });
  }

  /* ── 统计 ── */
  function libraryStats(libId) {
    return listShelf(libId).then(function (rows) {
      var reading = 0, finished = 0, pages = 0;
      rows.forEach(function (r) {
        if (r.progress) {
          pages += r.progress.page || 0;
          if (r.progress.finished) finished += 1;
          else reading += 1;
        }
      });
      return { books: rows.length, reading: reading, finished: finished, readPages: pages };
    });
  }

  /* ── 备份 ── */
  function buildBackup(libId) {
    return Promise.all([
      listLibraries(),
      listBooks(libId),
      DB.getAll('bookmarks'),
      DB.getAll('progress')
    ]).then(function (res) {
      var libraries = res[0], books = res[1];
      var ids = {};
      books.forEach(function (b) { ids[b.id] = true; });
      return {
        app: 'build_my_lib',
        schema: 1,
        exportedAt: new Date().toISOString(),
        libId: libId,
        libraries: libraries,
        books: books,
        bookmarks: res[2].filter(function (bm) { return ids[bm.bookId]; }),
        progress: res[3].filter(function (p) { return ids[p.bookId]; }),
        note: '备份不含 PDF 原文；换设备后导入备份再上传同名文件即可自动关联。'
      };
    });
  }

  function applyBackup(data) {
    if (!data || data.app !== 'build_my_lib') throw new Error('不是本应用的备份文件');
    var stat = { libraries: 0, books: 0, merged: 0, bookmarks: 0, progress: 0 };
    var libIdMap = {};

    return DB.getAll('libraries').then(function (existing) {
      var byId = {};
      existing.forEach(function (l) { byId[l.id] = l; });
      return (data.libraries || []).reduce(function (chain, lib) {
        return chain.then(function () {
          if (byId[lib.id]) { libIdMap[lib.id] = lib.id; return; }
          var rec = {
            id: lib.id,
            name: lib.name,
            desc: lib.desc || '',
            createdAt: lib.createdAt || Date.now(),
            updatedAt: Date.now()
          };
          libIdMap[lib.id] = rec.id;
          stat.libraries += 1;
          return DB.put('libraries', rec);
        });
      }, Promise.resolve());
    }).then(function () {
      return DB.getAll('books');
    }).then(function (existingBooks) {
      var byId = {}, byFileName = {};
      existingBooks.forEach(function (b) {
        byId[b.id] = b;
        byFileName[b.libId + '|' + b.fileName] = b;
      });
      return (data.books || []).reduce(function (chain, src) {
        return chain.then(function () {
          var targetLib = libIdMap[src.libId] || src.libId;
          var same = byId[src.id] || byFileName[targetLib + '|' + src.fileName];
          if (same) {
            same.title = src.title || same.title;
            same.author = src.author || same.author;
            same.tags = src.tags || same.tags;
            same.pageCount = src.pageCount || same.pageCount;
            stat.merged += 1;
            return DB.put('books', same);
          }
          var rec = {
            id: src.id,
            libId: targetLib,
            title: src.title || '未命名文档',
            author: src.author || '',
            tags: src.tags || [],
            pageCount: src.pageCount || 0,
            size: src.size || 0,
            fileName: src.fileName || '',
            addedAt: src.addedAt || Date.now(),
            lastOpenedAt: src.lastOpenedAt || 0,
            cover: src.cover || '',
            hasFile: false
          };
          stat.books += 1;
          return DB.put('books', rec);
        });
      }, Promise.resolve());
    }).then(function () {
      return (data.bookmarks || []).reduce(function (chain, bm) {
        return chain.then(function () { stat.bookmarks += 1; return DB.put('bookmarks', bm); });
      }, Promise.resolve());
    }).then(function () {
      return (data.progress || []).reduce(function (chain, p) {
        return chain.then(function () { stat.progress += 1; return DB.put('progress', p); });
      }, Promise.resolve());
    }).then(function () { return stat; });
  }

  function resetAll() { return DB.clearAll(); }

  global.LibStore = {
    uuid: uuid,
    guessFromName: guessFromName,
    listLibraries: listLibraries,
    ensureLibrary: ensureLibrary,
    createLibrary: createLibrary,
    updateLibrary: updateLibrary,
    deleteLibrary: deleteLibrary,
    getActiveLibId: getActiveLibId,
    setActiveLibId: setActiveLibId,
    getBook: getBook,
    listBooks: listBooks,
    listShelf: listShelf,
    importFile: importFile,
    attachFile: attachFile,
    getFile: getFile,
    updateBook: updateBook,
    removeBook: removeBook,
    listBookmarks: listBookmarks,
    listAllBookmarks: listAllBookmarks,
    addBookmark: addBookmark,
    removeBookmark: removeBookmark,
    getProgress: getProgress,
    saveProgress: saveProgress,
    libraryStats: libraryStats,
    buildBackup: buildBackup,
    applyBackup: applyBackup,
    resetAll: resetAll
  };
})(window);
