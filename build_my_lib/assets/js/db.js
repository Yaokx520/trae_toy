/*
 * db.js — IndexedDB 访问层
 * 数据库 build_my_lib v1
 *   libraries  分馆        { id, name, desc, createdAt, updatedAt }
 *   books      书目        { id, libId, title, author, tags[], pageCount, size, fileName,
 *                          addedAt, lastOpenedAt, cover, hasFile }
 *   files      原文        { bookId, blob }
 *   bookmarks  书签        { id, bookId, page, note, createdAt }
 *   progress   进度        { bookId, page, total, percent, updatedAt, finished }
 */
(function (global) {
  'use strict';

  var DB_NAME = 'build_my_lib';
  var DB_VERSION = 1;
  var conn = null;

  function open() {
    if (conn) return Promise.resolve(conn);
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error('当前浏览器不支持 IndexedDB，无法保存书籍'));
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (ev) {
        var db = req.result;
        if (ev.oldVersion < 1) {
          db.createObjectStore('libraries', { keyPath: 'id' });
          var books = db.createObjectStore('books', { keyPath: 'id' });
          books.createIndex('libId', 'libId');
          books.createIndex('addedAt', 'addedAt');
          db.createObjectStore('files', { keyPath: 'bookId' });
          var bm = db.createObjectStore('bookmarks', { keyPath: 'id' });
          bm.createIndex('bookId', 'bookId');
          var pr = db.createObjectStore('progress', { keyPath: 'bookId' });
          pr.createIndex('updatedAt', 'updatedAt');
        }
      };
      req.onsuccess = function () { conn = req.result; resolve(conn); };
      req.onerror = function () { reject(req.error); };
      req.onblocked = function () { reject(new Error('数据库被其他标签页占用，请关闭后重试')); };
    });
  }

  function run(store, mode, action) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, mode);
        var os = tx.objectStore(store);
        var out;
        try { out = action(os, tx); } catch (err) { reject(err); return; }
        tx.oncomplete = function () {
          if (out && typeof out === 'object' && 'result' in out) resolve(out.result);
          else resolve(out);
        };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function getAll(store) { return run(store, 'readonly', function (os) { return os.getAll(); }); }
  function get(store, key) { return run(store, 'readonly', function (os) { return os.get(key); }); }
  function put(store, value) { return run(store, 'readwrite', function (os) { return os.put(value); }); }
  function del(store, key) { return run(store, 'readwrite', function (os) { return os.delete(key); }); }
  function clear(store) { return run(store, 'readwrite', function (os) { return os.clear(); }); }

  function getAllByIndex(store, indexName, value) {
    return run(store, 'readonly', function (os) {
      return os.index(indexName).getAll(IDBKeyRange.only(value));
    });
  }

  function deleteByIndex(store, indexName, value) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, 'readwrite');
        var os = tx.objectStore(store);
        var req = os.index(indexName).openKeyCursor(IDBKeyRange.only(value));
        req.onsuccess = function () {
          var cur = req.result;
          if (!cur) return;
          os.delete(cur.primaryKey);
          cur.continue();
        };
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function putMany(store, values) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, 'readwrite');
        var os = tx.objectStore(store);
        values.forEach(function (v) { os.put(v); });
        tx.oncomplete = function () { resolve(values.length); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function clearAll() {
    return open().then(function (db) {
      var names = ['libraries', 'books', 'files', 'bookmarks', 'progress'];
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(names, 'readwrite');
        names.forEach(function (n) { tx.objectStore(n).clear(); });
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  /** 统计各表记录数，用于设置页展示存储占用 */
  function stats() {
    return open().then(function (db) {
      var names = ['libraries', 'books', 'files', 'bookmarks', 'progress'];
      return Promise.all(names.map(function (n) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(n, 'readonly');
          var req = tx.objectStore(n).count();
          req.onsuccess = function () { resolve([n, req.result]); };
          req.onerror = function () { reject(req.error); };
        });
      })).then(function (pairs) {
        var out = {};
        pairs.forEach(function (p) { out[p[0]] = p[1]; });
        return out;
      });
    });
  }

  global.LibDB = {
    open: open,
    getAll: getAll,
    get: get,
    put: put,
    delete: del,
    clear: clear,
    getAllByIndex: getAllByIndex,
    deleteByIndex: deleteByIndex,
    putMany: putMany,
    clearAll: clearAll,
    stats: stats
  };
})(window);
