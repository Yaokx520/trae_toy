/*
 * formats.js — 多格式支持
 * PDF（PDF.js） / Word .docx（mammoth） / 纯文本 .txt .md / 表格 .xlsx .xls .csv（SheetJS）
 */
(function (global) {
  'use strict';

  var LABELS = { pdf: 'PDF', docx: 'Word', txt: '文本', sheet: '表格' };

  function kindOf(fileName) {
    var m = String(fileName || '').match(/\.([A-Za-z0-9]+)$/);
    var ext = m ? m[1].toLowerCase() : '';
    if (ext === 'pdf') return 'pdf';
    if (ext === 'docx') return 'docx';
    if (ext === 'doc') return 'doc-legacy';
    if (ext === 'txt' || ext === 'md' || ext === 'markdown' || ext === 'log') return 'txt';
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return 'sheet';
    return '';
  }

  function labelOf(kind) { return LABELS[kind] || '文档'; }

  function bufferOf(blob) {
    return Promise.resolve(blob.arrayBuffer());
  }

  /** 解析文件，产出入库所需信息 */
  function inspect(file) {
    var kind = kindOf(file.name);
    if (!kind) return Promise.reject(new Error('不支持的文件类型：' + file.name));
    if (kind === 'doc-legacy') {
      return Promise.reject(new Error('暂不支持旧版 .doc，请用 Word 另存为 .docx 后再上传'));
    }

    if (kind === 'pdf') {
      return global.LibPDF.inspect(file).then(function (info) {
        return {
          kind: 'pdf',
          pageCount: info.pageCount,
          cover: info.cover,
          metaTitle: info.metaTitle,
          metaAuthor: info.metaAuthor,
          extra: {}
        };
      });
    }

    if (kind === 'txt') {
      return bufferOf(file).then(function (buf) {
        var text = new TextDecoder('utf-8').decode(buf);
        // 兼容 GBK 文本：UTF-8 解码出现大量替换字符时按 GBK 再试一次
        var bad = (text.match(/\uFFFD/g) || []).length;
        if (bad > 5) {
          try { text = new TextDecoder('gbk').decode(buf); } catch (e) { /* 保持 UTF-8 结果 */ }
        }
        var firstLine = (text.split(/\r?\n/).find(function (l) { return l.trim(); }) || '').trim();
        return {
          kind: 'txt',
          pageCount: 0,
          cover: '',
          metaTitle: firstLine && firstLine.length <= 40 ? firstLine.replace(/^#+\s*/, '') : '',
          metaAuthor: '',
          extra: { chars: text.length }
        };
      });
    }

    if (kind === 'docx') {
      return bufferOf(file).then(function (buf) {
        return global.mammoth.extractRawText({ arrayBuffer: buf }).then(function (res) {
          var text = String(res.value || '').trim();
          var firstLine = (text.split(/\r?\n/).find(function (l) { return l.trim(); }) || '').trim();
          return {
            kind: 'docx',
            pageCount: 0,
            cover: '',
            metaTitle: firstLine && firstLine.length <= 40 ? firstLine : '',
            metaAuthor: '',
            extra: { chars: text.length }
          };
        });
      });
    }

    // 表格
    return bufferOf(file).then(function (buf) {
      var wb = global.XLSX.read(new Uint8Array(buf), { type: 'array' });
      var rows = 0;
      wb.SheetNames.forEach(function (name) {
        var ws = wb.Sheets[name];
        if (!ws || !ws['!ref']) return;
        var range = global.XLSX.utils.decode_range(ws['!ref']);
        rows += range.e.r - range.s.r + 1;
      });
      return {
        kind: 'sheet',
        pageCount: 0,
        cover: '',
        metaTitle: '',
        metaAuthor: '',
        extra: { sheets: wb.SheetNames.length, rows: rows, names: wb.SheetNames }
      };
    });
  }

  /* ── 渲染：把文件内容画到给定容器里 ── */
  function render(container, kind, blob, onSheet) {
    if (kind === 'txt') {
      return bufferOf(blob).then(function (buf) {
        var text = new TextDecoder('utf-8').decode(buf);
        if ((text.match(/\uFFFD/g) || []).length > 5) {
          try { text = new TextDecoder('gbk').decode(buf); } catch (e) {}
        }
        container.innerHTML = '';
        var doc = document.createElement('div');
        doc.className = 'flow-doc text-doc';
        text.split(/\r?\n\s*\r?\n/).forEach(function (para) {
          var p = document.createElement('p');
          p.textContent = para;
          doc.appendChild(p);
        });
        container.appendChild(doc);
      });
    }

    if (kind === 'docx') {
      return bufferOf(blob).then(function (buf) {
        return global.mammoth.convertToHtml({ arrayBuffer: buf }).then(function (res) {
          container.innerHTML = '';
          var doc = document.createElement('div');
          doc.className = 'flow-doc word-doc';
          doc.innerHTML = res.value || '<p class="muted">这个 Word 文档没有可显示的文字内容。</p>';
          container.appendChild(doc);
        });
      });
    }

    if (kind === 'sheet') {
      return bufferOf(blob).then(function (buf) {
        var wb = global.XLSX.read(new Uint8Array(buf), { type: 'array' });
        container.innerHTML = '';
        var doc = document.createElement('div');
        doc.className = 'flow-doc sheet-doc';
        var tabs = document.createElement('div');
        tabs.className = 'sheet-tabs';
        var panels = document.createElement('div');
        panels.className = 'sheet-panels';

        wb.SheetNames.forEach(function (name, i) {
          var ws = wb.Sheets[name];
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sheet-tab' + (i === 0 ? ' active' : '');
          btn.textContent = name;
          var panel = document.createElement('section');
          panel.className = 'sheet-panel' + (i === 0 ? ' active' : '');
          panel.dataset.sheet = name;
          if (ws && ws['!ref']) {
            panel.innerHTML = global.XLSX.utils.sheet_to_html(ws, { id: 'sheet-' + i });
          } else {
            panel.innerHTML = '<p class="muted">空工作表</p>';
          }
          btn.addEventListener('click', function () {
            Array.prototype.forEach.call(tabs.children, function (b) { b.classList.remove('active'); });
            Array.prototype.forEach.call(panels.children, function (p) { p.classList.remove('active'); });
            btn.classList.add('active');
            panel.classList.add('active');
            if (typeof onSheet === 'function') onSheet(name);
          });
          tabs.appendChild(btn);
          panels.appendChild(panel);
        });

        doc.appendChild(tabs);
        doc.appendChild(panels);
        container.appendChild(doc);
      });
    }

    return Promise.reject(new Error('该格式无法在内置阅读器中打开'));
  }

  global.LibFormat = {
    kindOf: kindOf,
    labelOf: labelOf,
    inspect: inspect,
    render: render
  };
})(window);
