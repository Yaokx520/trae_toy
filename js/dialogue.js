/* dialogue.js — 台词引擎（李杜互谈 / NPC / 路人闲话）
 *
 * 对外接口（供后续扩写台词用）：
 *   Dialogue.add({ id?, kind, who, place?, chapter?, cond?, lines, effect?, once? })  注册一条，返回 id
 *   Dialogue.get(id)                     取一条
 *   Dialogue.all()                       全部台词
 *   Dialogue.available({ place, person, kind })  当前可用的台词（已按条件与 once 过滤）
 *   Dialogue.has({ place, person })      是否还有可听的台词
 *   Dialogue.play(id)                    播放指定台词，返回是否播成功
 *   Dialogue.playRandom({ place, person })  随机播一条可用的
 *   Dialogue.close()                     关闭浮层
 *
 * 台词数据见 data/dialogues/dialogues.json，字段说明同文件内的 schema。
 * 运行时也可以直接：Dialogue.add({ kind:'npc', who:['李白'], lines:[{who:'libai',say:'……'}] })
 */
(function (global) {
  'use strict';

  var Dlg = {};
  var runtime = [];
  var seq = 0;

  function listAll() {
    var base = (global.Data && Data.dialogues) || [];
    return base.concat(runtime);
  }

  function personName(who) {
    if (!who || who === 'narrator') return '旁白';
    var p = global.Data && Data.person ? Data.person(who) : null;
    return p ? p.name : who;
  }

  function condOk(d, ctx) {
    var st = global.State ? State.get() : null;
    if (!st) return true;
    if (d.chapter && ctx && ctx.chapterId && d.chapter !== ctx.chapterId) return false;
    if (d.cond) {
      if (d.cond.flags && d.cond.flags.some(function (f) { return !st.flags[f]; })) return false;
      if (d.cond.notFlags && d.cond.notFlags.some(function (f) { return st.flags[f]; })) return false;
      if (typeof d.cond.minxin === 'number' && st.stats.shiming < d.cond.minxin) return false;
      if (typeof d.cond.shiming === 'number' && st.stats.shiming < d.cond.shiming) return false;
    }
    if (d.place && ctx && ctx.place && d.place !== ctx.place) return false;
    if (d.who && ctx && ctx.person && d.who.indexOf(ctx.person) < 0) return false;
    if (d.kind && ctx && ctx.kind && d.kind !== ctx.kind) return false;
    if (ctx && ctx.chapterId && d.chapter && d.chapter !== ctx.chapterId) return false;
    if (d.once !== false && st.flags['talk_' + d.id]) return false;
    return true;
  }

  Dlg.add = function (entry) {
    if (!entry || !entry.lines || !entry.lines.length) return null;
    if (!entry.id) entry.id = 'custom_' + (++seq);
    runtime.push(entry);
    return entry.id;
  };

  Dlg.get = function (id) {
    return listAll().filter(function (d) { return d.id === id; })[0] || null;
  };

  Dlg.all = function () { return listAll(); };

  Dlg.available = function (ctx) {
    ctx = ctx || {};
    if (!ctx.place && !ctx.person && !ctx.kind) {
      var st = global.State ? State.get() : null;
      var ch = st && global.Data ? Data.chapter(st.chapterId) : null;
      if (ch) ctx.place = ch.place;
    }
    return listAll().filter(function (d) { return condOk(d, ctx); });
  };

  /* 忽略「只自动播一次」的限制，用于「再听一遍」 */
  function matched(ctx) {
    var pool = Dlg.available(ctx);
    if (pool.length) return pool;
    ctx = ctx || {};
    return listAll().filter(function (d) {
      var once = d.once;
      d.once = false;
      var ok = condOk(d, ctx);
      d.once = once;
      return ok;
    });
  }

  Dlg.matched = matched;

  Dlg.has = function (ctx) { return matched(ctx).length > 0; };

  /* ── 浮层 ── */
  var overlay = null, card = null, linesBox = null, footBtn = null;
  var current = null, shown = 0, finished = false;

  function ensureEl() {
    if (overlay) return;
    overlay = U.el('div', 'talk-mask');
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="talk-card" role="dialog" aria-modal="true">' +
      '  <div class="talk-head"><span class="talk-title"></span>' +
      '    <button class="icon-btn talk-close" aria-label="关闭">✕</button></div>' +
      '  <div class="talk-lines"></div>' +
      '  <div class="talk-foot">' +
      '    <button class="btn ghost small talk-skip">跳过</button>' +
      '    <button class="btn primary small talk-next">下一句</button>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(overlay);
    card = overlay.querySelector('.talk-card');
    linesBox = overlay.querySelector('.talk-lines');
    footBtn = overlay.querySelector('.talk-next');

    overlay.querySelector('.talk-close').addEventListener('click', Dlg.close);
    overlay.querySelector('.talk-skip').addEventListener('click', function () {
      renderAll();
      Dlg.close();
    });
    footBtn.addEventListener('click', nextLine);
    card.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      nextLine();
    });
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) Dlg.close();
    });
    document.addEventListener('keydown', function (e) {
      if (!overlay || overlay.hidden) return;
      if (e.key === 'Escape') { Dlg.close(); return; }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nextLine(); }
    });
  }

  function whoLabel(who) {
    if (!who || who === 'narrator') return '';
    return personName(who);
  }

  function lineEl(line) {
    var name = whoLabel(line.who);
    var div = U.el('div', 'talk-line' + (line.who === 'narrator' ? ' narr' : ''));
    div.innerHTML =
      (name ? '<span class="talk-who">' + U.esc(name) + '</span>' : '') +
      '<span class="talk-say">' + U.esc(line.say || '') + '</span>';
    return div;
  }

  function renderNext() {
    if (!current || shown >= current.lines.length) return false;
    linesBox.appendChild(lineEl(current.lines[shown]));
    linesBox.scrollTop = linesBox.scrollHeight;
    shown++;
    return true;
  }

  function renderAll() {
    if (!current) return;
    while (renderNext()) { /* 全出 */ }
    finish();
  }

  function nextLine() {
    if (!current || finished) { Dlg.close(); return; }
    Audio.play('click');
    if (!renderNext()) finish();
  }

  function finish() {
    if (finished) return;
    finished = true;
    footBtn.textContent = '嗯';
    var st = global.State ? State.get() : null;
    if (st) {
      var first = !st.flags['talk_' + current.id];
      var notes = null;
      if (first) {
        st.flags['talk_' + current.id] = true;
        notes = State.apply(current.effect);
      }
      if (notes && notes.length) U.toast(notes.join(' · '));
      State.save(State.lastSlot());
      if (global.Book) Book.updateStatus();
    }
    Audio.play('chime');
  }

  Dlg.play = function (id) {
    var d = Dlg.get(id);
    if (!d) { U.toast('没有这段台词'); return false; }
    ensureEl();
    current = d;
    shown = 0;
    finished = false;
    var names = (d.who || []).map(personName).filter(function (n) { return n && n !== '旁白'; });
    var title = names.length ? names.join(' · ') : '闲话';
    if (d.kind === 'pair') title = names.join(' × ') || title;
    overlay.querySelector('.talk-title').textContent = title;
    linesBox.innerHTML = '';
    footBtn.textContent = '下一句';
    overlay.hidden = false;
    requestAnimationFrame(function () { overlay.classList.add('in'); });
    Audio.play('pluck');
    renderNext();
    return true;
  };

  Dlg.playRandom = function (ctx) {
    var pool = Dlg.available(ctx);
    if (!pool.length) pool = matched(ctx);
    if (!pool.length) return false;
    /* 优先李杜互谈，其次人物，最后路人闲话 */
    var weight = { pair: 0, npc: 1, ambient: 2 };
    function rank(d) { return typeof weight[d.kind] === 'number' ? weight[d.kind] : 3; }
    var best = Math.min.apply(null, pool.map(rank));
    var top = pool.filter(function (d) { return rank(d) === best; });
    var pick = top[Math.floor(Math.random() * top.length)];
    return Dlg.play(pick.id);
  };

  Dlg.close = function () {
    if (!overlay) return;
    overlay.classList.remove('in');
    setTimeout(function () {
      overlay.hidden = true;
      current = null;
    }, 220);
  };

  global.Dialogue = Dlg;
})(window);
