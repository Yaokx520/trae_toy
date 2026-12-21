/* games.js — 三个舆图小游戏：舆图拼图 / 古今地名连连看 / 驿路定位 */
(function (global) {
  'use strict';

  var G = {};

  function reward(flag, label) {
    var st = State.get();
    if (!st.flags[flag]) {
      st.flags[flag] = true;
      State.apply({ jianwen: 2, qian: 5 });
      U.toast(label + '：诗名 +2 · 财力 +5');
      Audio.play('reward');
    } else {
      U.toast(label + '：又长了一点诗名');
      Audio.play('click');
    }
    State.save(State.lastSlot());
    if (global.Book) Book.updateStatus();
  }

  /* 拼图区划只允许来自 manifest.games.puzzleRegions；
     引擎不内置任何篇目专属的“道/路”名单。 */
  function puzzleRegions() {
    var g = (Data.campaign && Data.campaign.games) || {};
    return Array.isArray(g.puzzleRegions) ? g.puzzleRegions : [];
  }

  function pickerModal() {
    var body = U.el('div', '');
    var puzzleCard = puzzleRegions().length >= 6
      ? '  <div class="mini-card" data-g="puzzle"><b>舆图拼图</b><span>把六个政区放回该去的地方</span></div>'
      : '';
    body.innerHTML =
      '<p class="hint">阿土把罗盘往地上一搁：「光走路不长记性。来，考你几样。」</p>' +
      '<div class="card-grid" style="margin-top:12px">' +
      puzzleCard +
      '  <div class="mini-card" data-g="match"><b>古今地名连连看</b><span>历史地名对今名</span></div>' +
      '  <div class="mini-card" data-g="route"><b>驿路定位</b><span>这条路连着哪两座城</span></div>' +
      '</div>';
    var api = U.modal({ title: '舆图考校', body: body, actions: [{ text: '改日再考', kind: 'ghost' }] });
    U.$$('.mini-card', body).forEach(function (c) {
      c.addEventListener('click', function () {
        api.close();
        var g = c.dataset.g;
        if (g === 'puzzle') puzzle();
        else if (g === 'match') match();
        else route();
      });
    });
  }

  /* ── 一、舆图拼图（政区名单来自 manifest.games.puzzleRegions） ── */
  function puzzle() {
    var REGIONS = puzzleRegions();
    if (REGIONS.length < 6) { U.toast('本卷尚未配置舆图拼图政区'); return; }
    var order = REGIONS.map(function (d) { return d.id; });
    var shuffled = order.slice().sort(function () { return Math.random() - .5; });
    var body = U.el('div', 'game-board');
    body.innerHTML =
      '<p class="hint">先点一块政区名牌，再点上方对应位置。六个政区的方位提示都写在格子里。</p>' +
      '<div class="puzzle-grid" id="pzGrid">' + order.map(function (id, i) {
        var d = REGIONS.filter(function (x) { return x.id === id; })[0];
        return '<div class="puzzle-slot" data-slot="' + id + '">' + (i + 1) + '　' + U.esc(d.hint || d.name) + '<br><small>待置</small></div>';
      }).join('') + '</div>' +
      '<div class="puzzle-pool" id="pzPool">' + shuffled.map(function (id) {
        var d = REGIONS.filter(function (x) { return x.id === id; })[0];
        return '<button class="puzzle-piece" data-piece="' + id + '">' + U.esc(d.name) + '</button>';
      }).join('') + '</div>' +
      '<p class="hint" id="pzTip">把六个政区一一归位。</p>';
    var api = U.modal({ title: '舆图拼图', body: body, actions: [{ text: '收起', kind: 'ghost' }] });
    var sel = null, done = 0;

    U.$$('#pzPool .puzzle-piece', body).forEach(function (b) {
      b.addEventListener('click', function () {
        U.$$('#pzPool .puzzle-piece', body).forEach(function (x) { x.classList.remove('sel'); });
        sel = b.dataset.piece;
        b.classList.add('sel');
      });
    });
    U.$$('#pzGrid .puzzle-slot', body).forEach(function (slot) {
      slot.addEventListener('click', function () {
        if (!sel) { U.toast('先选一块牌子'); return; }
        if (slot.classList.contains('filled')) return;
        if (slot.dataset.slot === sel) {
          slot.classList.add('filled');
          var piece = U.$('#pzPool [data-piece="' + sel + '"]', body);
          if (piece) { piece.classList.add('used'); piece.disabled = true; }
          slot.innerHTML = REGIONS.filter(function (d) { return d.id === sel; })[0].name;
          done++;
          Audio.play('pluck');
          sel = null;
          if (done === REGIONS.length) {
            U.$('#pzTip', body).innerHTML = '<b>六区归位。</b>阿土哼了一声：「记性好，路才走得远。」';
            reward('game_puzzle', '舆图拼图');
          }
        } else {
          slot.classList.add('wrong');
          Audio.play('fail');
          setTimeout(function () { slot.classList.remove('wrong'); }, 400);
          U.$('#pzTip', body).textContent = '错位了。' + slot.textContent.replace(/[0-9\s　待置]/g, '') + '不在这个方位。';
        }
      });
    });
    return api;
  }

  /* ── 二、古今地名连连看 ── */
  function match() {
    var pool = (Data.names || []).slice();
    if (pool.length < 6) { U.toast('地名册还没抄完'); return; }
    var picked = [];
    while (picked.length < 6) {
      var n = pool[Math.floor(Math.random() * pool.length)];
      if (picked.indexOf(n) < 0) picked.push(n);
    }
    var left = picked.map(function (n) { return n.hist; }).sort(function () { return Math.random() - .5; });
    var right = picked.map(function (n) { return n.modern; }).sort(function () { return Math.random() - .5; });
    var body = U.el('div', 'game-board');
    body.innerHTML =
      '<p class="hint">左边是宋代旧名（历史地名），右边是今名。点一个，再点一个。</p>' +
      '<div class="match-cols"><div class="match-col" id="mcL">' +
      left.map(function (t) { return '<button class="match-item" data-side="l" data-v="' + U.esc(t) + '">' + U.esc(t) + '</button>'; }).join('') +
      '</div><div class="match-col" id="mcR">' +
      right.map(function (t) { return '<button class="match-item" data-side="r" data-v="' + U.esc(t) + '">' + U.esc(t) + '</button>'; }).join('') +
      '</div></div>' +
      '<p class="hint" id="mcTip">已对 0 / 6</p>';
    var api = U.modal({ title: '古今地名连连看', body: body, actions: [{ text: '收起', kind: 'ghost' }] });
    var selL = null, selR = null, done = 0;

    function pairOf(histName, modern) {
      return picked.filter(function (n) { return n.hist === histName && n.modern === modern; })[0];
    }

    function tryPair() {
      if (!selL || !selR) return;
      var pair = pairOf(selL.dataset.v, selR.dataset.v);
      if (pair) {
        selL.classList.add('done'); selR.classList.add('done');
        selL.disabled = true; selR.disabled = true;
        done++;
        Audio.play('pluck');
        U.$('#mcTip', body).textContent = '对上了：' + pair.hist + ' → ' + pair.modern +
          (pair.note ? '（' + pair.note + '）' : '') + '　已对 ' + done + ' / 6';
        if (done === 6) {
          U.$('#mcTip', body).innerHTML = '<b>都对上了。</b>「地名会改，土不会跑。」';
          reward('game_match', '古今地名连连看');
        }
      } else {
        var a = selL, b = selR;
        a.classList.add('wrong'); b.classList.add('wrong');
        Audio.play('fail');
        setTimeout(function () {
          a.classList.remove('wrong', 'sel'); b.classList.remove('wrong', 'sel');
        }, 400);
      }
      selL = selR = null;
    }

    U.$$('.match-item', body).forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.classList.contains('done')) return;
        if (b.dataset.side === 'l') {
          if (selL) selL.classList.remove('sel');
          selL = b;
        } else {
          if (selR) selR.classList.remove('sel');
          selR = b;
        }
        b.classList.add('sel');
        tryPair();
      });
    });
    return api;
  }

  /* ── 三、驿路定位 ── */
  function route() {
    var routes = ((Data.geo && Data.geo.routes) ||
      (Data.campaign && Data.campaign.map && Data.campaign.map.routes) || []).filter(function (r) {
      return Data.place(r.from) && Data.place(r.to);
    });
    if (!routes.length) { U.toast('驿路还没画好'); return; }
    var r = routes[Math.floor(Math.random() * routes.length)];
    var a = Data.place(r.from), b = Data.place(r.to);
    var others = Data.places.filter(function (p) { return p.id !== a.id && p.id !== b.id; });
    others.sort(function () { return Math.random() - .5; });
    var nodes = [a, b].concat(others.slice(0, 4)).sort(function () { return Math.random() - .5; });

    var body = U.el('div', 'game-board');
    body.innerHTML =
      '<p class="hint">阿土问：<b>' + U.esc(r.name || '这条驿路') + '</b>（约 ' + U.esc(String(r.days || '?')) +
      ' 日程）连着哪两座城？点两个。</p>' +
      '<div class="route-board"><svg viewBox="0 0 640 400">' +
      '<rect width="640" height="400" fill="#F6EEDD"/>' +
      '<path d="M40 300 Q200 260 320 280 T600 240" stroke="#9DAFAE" stroke-width="6" fill="none" opacity=".5"/>' +
      '<path d="M60 110 Q220 150 360 120 T620 90" stroke="#9DAFAE" stroke-width="5" fill="none" opacity=".45"/>' +
      nodes.map(function (p, i) {
        var x = 90 + (i % 3) * 230 + (i > 2 ? 40 : 0);
        var y = i < 3 ? 130 : 300;
        return '<g class="route-node" data-pid="' + p.id + '" transform="translate(' + x + ',' + y + ')">' +
          '<circle r="9" fill="#F6EFDF" stroke="#8A7E6D" stroke-width="1.6"/>' +
          '<text x="14" y="5" font-size="14" fill="#241F1A">' + U.esc(p.hist) + '</text></g>';
      }).join('') +
      '</svg></div>' +
      '<p class="hint" id="rtTip">已选 0 / 2</p>';
    var api = U.modal({ title: '驿路定位', body: body, actions: [{ text: '收起', kind: 'ghost' }] });
    var chosen = [];

    U.$$('.route-node', body).forEach(function (g) {
      g.addEventListener('click', function () {
        var pid = g.dataset.pid;
        if (chosen.indexOf(pid) >= 0) return;
        chosen.push(pid);
        g.classList.add('right');
        U.$('#rtTip', body).textContent = '已选 ' + chosen.length + ' / 2';
        if (chosen.length === 2) {
          var ok = (chosen[0] === a.id && chosen[1] === b.id) || (chosen[0] === b.id && chosen[1] === a.id);
          if (ok) {
            U.$('#rtTip', body).innerHTML = '<b>对了。</b>' + U.esc(r.name) + '：' + U.esc(a.hist) + ' — ' + U.esc(b.hist) +
              '，约 ' + U.esc(String(r.days || '?')) + ' 日程。';
            reward('game_route', '驿路定位');
          } else {
            Audio.play('fail');
            U.$('#rtTip', body).textContent = '不对。这条路不经过你点的这两处。再想想方向。';
            U.$$('.route-node', body).forEach(function (x) { x.classList.remove('right'); });
            chosen = [];
          }
        }
      });
    });
    return api;
  }

  G.pick = pickerModal;
  G.puzzle = puzzle;
  G.match = match;
  G.route = route;

  global.Games = G;
})(window);
