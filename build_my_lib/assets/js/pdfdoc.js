/*
 * pdfdoc.js — PDF.js 封装
 * 负责：打开文档、读取元信息、渲染首页封面
 */
(function (global) {
  'use strict';

  var BASE = 'assets/vendor/pdfjs/';
  var ready = false;

  function init() {
    if (ready) return global.pdfjsLib;
    if (!global.pdfjsLib) throw new Error('PDF 解析库未加载');
    global.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.js';
    ready = true;
    return global.pdfjsLib;
  }

  /** 打开 PDF，返回 { doc } ；调用方负责 doc.destroy() */
  function open(source) {
    var pdfjs = init();
    return Promise.resolve(source.arrayBuffer()).then(function (buf) {
      return pdfjs.getDocument({
        data: new Uint8Array(buf),
        cMapUrl: BASE + 'cmaps/',
        cMapPacked: true,
        standardFontDataUrl: BASE + 'standard_fonts/'
      }).promise;
    });
  }

  /** 渲染首页为 JPEG DataURL，用作书架封面 */
  function renderCover(page, targetWidth) {
    var viewport = page.getViewport({ scale: 1 });
    var scale = Math.min(2, Math.max(0.2, (targetWidth || 360) / viewport.width));
    var vp = page.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
      try { return canvas.toDataURL('image/jpeg', 0.78); } catch (e) { return ''; }
    });
  }

  /** 读取 PDF 的形状信息：页数、内嵌标题/作者、首页封面 */
  function inspect(blob) {
    return open(blob).then(function (doc) {
      var result = { pageCount: doc.numPages, metaTitle: '', metaAuthor: '', cover: '' };
      var metaTask = doc.getMetadata().catch(function () { return { info: {} }; });
      return metaTask.then(function (meta) {
        var info = (meta && meta.info) || {};
        result.metaTitle = String(info.Title || '').trim();
        result.metaAuthor = String(info.Author || '').trim();
        return doc.getPage(1);
      }).then(function (page) {
        return renderCover(page, 360);
      }).then(function (cover) {
        result.cover = cover;
        doc.destroy();
        return result;
      }).catch(function (err) {
        doc.destroy();
        throw err;
      });
    });
  }

  global.LibPDF = { open: open, inspect: inspect, renderCover: renderCover };
})(window);
