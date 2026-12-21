/* feedback.js — 意象多媒体反馈、PNG 收藏卡与系统分享 */
(function (global) {
  'use strict';
  var F = {}, active = null;
  function lines(value) { return Array.isArray(value) ? value.join('\n') : (value || ''); }
  function closeActive() {
    if (!active) return;
    if (active._feedbackEsc) document.removeEventListener('keydown', active._feedbackEsc);
    active.remove(); active = null;
    document.body.classList.remove('feedback-open');
  }
  function loadImage(src) {
    return new Promise(function (resolve) {
      if (!src) { resolve(null); return; }
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }
  function rgb(hex) {
    var value = String(hex || '').replace('#', '');
    if (value.length === 3) value = value.split('').map(function (x) { return x + x; }).join('');
    if (!/^[0-9a-f]{6}$/i.test(value)) value = '9c3b30';
    return { r: parseInt(value.slice(0, 2), 16), g: parseInt(value.slice(2, 4), 16), b: parseInt(value.slice(4, 6), 16) };
  }
  function wrap(ctx, text, maxWidth, maxLines) {
    var chars = Array.from(String(text || '')), output = [], line = '';
    for (var i = 0; i < chars.length; i++) {
      if (chars[i] === '\n') {
        output.push(line); line = '';
        if (output.length >= maxLines) break;
        continue;
      }
      var next = line + chars[i];
      if (line && ctx.measureText(next).width > maxWidth) {
        output.push(line); line = chars[i];
        if (output.length >= maxLines) break;
      } else line = next;
    }
    if (output.length < maxLines && line) output.push(line);
    if (output.length === maxLines && (i < chars.length || line)) {
      var last = output.length - 1;
      while (output[last] && ctx.measureText(output[last] + '…').width > maxWidth) output[last] = output[last].slice(0, -1);
      output[last] += '…';
    }
    return output;
  }
  function drawCover(ctx, img, x, y, w, h) {
    if (!img) {
      var empty = ctx.createLinearGradient(x, y, x + w, y + h);
      empty.addColorStop(0, '#d8e2dd'); empty.addColorStop(1, '#aebebb');
      ctx.fillStyle = empty; ctx.fillRect(x, y, w, h); return;
    }
    var scale = Math.max(w / img.width, h / img.height), sw = w / scale, sh = h / scale;
    var sx = (img.width - sw) / 2, sy = Math.max(0, (img.height - sh) * 0.28);
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  function makeCard(opts) {
    return loadImage(opts.image).then(function (img) {
      var canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 1200;
      var ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('当前浏览器无法绘制卡片');
      var accent = opts.accent || '#9c3b30', color = rgb(accent);
      var deepAccent = 'rgb(' + [color.r, color.g, color.b].map(function (v, i) {
        return Math.round(v * 0.45 + [31, 48, 51][i] * 0.55);
      }).join(',') + ')';
      ctx.fillStyle = '#f7f1e5'; ctx.fillRect(0, 0, 900, 1200);
      ctx.fillStyle = accent; ctx.fillRect(0, 0, 12, 1200); ctx.fillRect(48, 42, 804, 5);
      drawCover(ctx, img, 48, 70, 804, 490);
      var shade = ctx.createLinearGradient(0, 330, 0, 560);
      shade.addColorStop(0, 'rgba(20,24,22,0)'); shade.addColorStop(1, 'rgba(20,24,22,.58)');
      ctx.fillStyle = shade; ctx.fillRect(48, 330, 804, 230);
      ctx.strokeStyle = 'rgba(' + color.r + ',' + color.g + ',' + color.b + ',.7)'; ctx.lineWidth = 2; ctx.strokeRect(48, 70, 804, 490);
      if (opts.glyph) {
        ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.82)';
        ctx.font = '132px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
        ctx.fillText(String(opts.glyph).slice(0, 2), 812, 518);
      }
      ctx.textAlign = 'left'; ctx.fillStyle = deepAccent;
      ctx.font = '24px KaiTi, STKaiti, "Noto Serif CJK SC", serif'; ctx.fillText(opts.kicker || '诗意收藏', 52, 616);
      var y = 674; ctx.fillStyle = '#2f2922'; ctx.font = 'bold 44px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
      wrap(ctx, opts.title || '一念入境', 796, 2).forEach(function (line) { ctx.fillText(line, 52, y); y += 58; });
      if (opts.subtitle) {
        y += 2; ctx.fillStyle = '#756b5e'; ctx.font = '23px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
        wrap(ctx, opts.subtitle, 796, 1).forEach(function (line) { ctx.fillText(line, 52, y); y += 38; });
      }
      if (lines(opts.verse)) {
        y += 22; ctx.fillStyle = deepAccent; ctx.font = '34px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
        wrap(ctx, lines(opts.verse), 796, 4).forEach(function (line) { ctx.fillText(line, 52, y); y += 52; });
      }
      if (opts.text) {
        y += 16; ctx.fillStyle = '#51483e'; ctx.font = '25px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
        wrap(ctx, opts.text, 796, 4).forEach(function (line) { ctx.fillText(line, 52, y); y += 42; });
      }
      ctx.strokeStyle = 'rgba(90,75,55,.28)'; ctx.beginPath(); ctx.moveTo(52, 1090); ctx.lineTo(848, 1090); ctx.stroke();
      ctx.fillStyle = '#756b5e'; ctx.font = '20px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
      var brand = (global.Data && Data.campaign && (Data.campaign.title || Data.campaign.name)) || '择一卷，入一生';
      ctx.fillText(brand, 52, 1132);
      ctx.fillStyle = '#938878'; ctx.font = '17px sans-serif'; ctx.fillText('一念入境 · 一纸收藏', 52, 1164);
      ctx.strokeStyle = deepAccent; ctx.lineWidth = 3; ctx.strokeRect(770, 1110, 68, 58);
      ctx.fillStyle = deepAccent; ctx.font = '25px KaiTi, STKaiti, "Noto Serif CJK SC", serif'; ctx.textAlign = 'center';
      ctx.fillText('诗', 793, 1137); ctx.fillText('藏', 815, 1160);
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) { if (blob) resolve(blob); else reject(new Error('图片生成失败')); }, 'image/png');
      });
    });
  }
  function filename(opts) {
    return String(opts.filename || opts.title || '诗意收藏卡').replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-') + '.png';
  }
  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }
  F.download = function (opts) {
    return makeCard(opts).then(function (blob) {
      saveBlob(blob, filename(opts)); U.toast('PNG 诗意卡已导出，可保存或分享'); return blob;
    }).catch(function (err) { U.toast(err.message || '卡片导出失败', 'err'); throw err; });
  };
  F.share = function (opts) {
    return makeCard(opts).then(function (blob) {
      var file = new File([blob], filename(opts), { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        return navigator.share({ files: [file], title: opts.title || '诗意收藏卡', text: lines(opts.verse) || opts.text || '一念入境，一纸收藏。' });
      }
      saveBlob(blob, filename(opts)); U.toast('当前浏览器不支持直接分享，已改为导出 PNG');
    }).catch(function (err) {
      if (err && err.name === 'AbortError') return;
      U.toast(err.message || '分享未完成', 'err'); throw err;
    });
  };
  F.show = function (opts) {
    closeActive();
    var previousFocus = document.activeElement, finished = false, root = U.el('div', 'feedback-mask');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', opts.title || '意象反馈');
    var verse = lines(opts.verse);
    root.innerHTML = '<section class="feedback-panel" style="--fb-accent:' + U.esc(opts.accent || '#9c3b30') + '">' +
      '<div class="feedback-visual">' + (opts.image ? '<img src="' + U.esc(opts.image) + '" alt="' + U.esc(opts.subtitle || opts.title || '国风意境') + '">' : '') +
      '<div class="feedback-shade"></div><span class="feedback-glyph">' + U.esc(opts.glyph || '诗') + '</span>' +
      '<div class="feedback-motes" aria-hidden="true">' + [0,1,2,3,4,5].map(function (i) { return '<i style="--mote:' + i + '"></i>'; }).join('') + '</div></div>' +
      '<div class="feedback-copy"><p class="feedback-kicker">' + U.esc(opts.kicker || '意象已醒') + '</p><h3>' + U.esc(opts.title || '一念入境') + '</h3>' +
      (opts.subtitle ? '<p class="feedback-subtitle">' + U.esc(opts.subtitle) + '</p>' : '') +
      (verse ? '<div class="feedback-verse">' + U.esc(verse).replace(/\n/g, '<br>') + '</div>' : '') +
      (opts.text ? '<p class="feedback-text">' + U.esc(opts.text) + '</p>' : '') + '</div>' +
      '<div class="feedback-actions"><button type="button" class="btn ghost feedback-export">导出 PNG</button>' +
      ((navigator.share && navigator.canShare) ? '<button type="button" class="btn ghost feedback-share">分享</button>' : '') +
      '<button type="button" class="btn primary feedback-continue">' + U.esc(opts.continueText || '收下这一刻') + '</button></div>' +
      '<p class="feedback-hint">诗意卡包含画面与所选文字，可收藏或分享</p></section>';
    document.body.appendChild(root); document.body.classList.add('feedback-open'); active = root; Audio.play(opts.sound || 'chime');
    function done() {
      if (finished) return; finished = true; closeActive();
      if (previousFocus && previousFocus.focus) previousFocus.focus();
      if (typeof opts.onContinue === 'function') opts.onContinue();
    }
    root.querySelector('.feedback-continue').addEventListener('click', done);
    root.querySelector('.feedback-export').addEventListener('click', function () {
      var btn = this; btn.disabled = true; btn.textContent = '绘卡中…';
      F.download(opts).then(function () { btn.disabled = false; btn.textContent = '再导一张'; }).catch(function () { btn.disabled = false; btn.textContent = '重试导出'; });
    });
    var share = root.querySelector('.feedback-share');
    if (share) share.addEventListener('click', function () { share.disabled = true; F.share(opts).then(function () { share.disabled = false; }).catch(function () { share.disabled = false; }); });
    root.addEventListener('click', function (e) { if (e.target === root) done(); });
    root._feedbackEsc = function (e) { if (e.key === 'Escape' && active === root) done(); };
    document.addEventListener('keydown', root._feedbackEsc);
    requestAnimationFrame(function () { root.classList.add('in'); });
    return { close: done, options: opts };
  };
  global.Feedback = F;
})(window);
