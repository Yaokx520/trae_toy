/* map.js — 水墨舆图与土地公 */
(function (global) {
  'use strict';

  var M = {};
  var W = 1000, H = 620;
  var selected = null;

  function px(p) { return [Math.round((p.map && p.map.x || .5) * W), Math.round((p.map && p.map.y || .5) * H)]; }

  function placeById(id) { return Data.place(id); }

  function isVisited(id) {
    return State.get().places.indexOf(id) >= 0;
  }

  /* ── 底图 ── */
  function baseSvg() {
    return '' +
      '<defs>' +
      '  <linearGradient id="landGrad" x1="0" y1="0" x2="0" y2="1">' +
      '    <stop offset="0%" stop-color="#F2E8D4"/><stop offset="100%" stop-color="#E4D6B7"/>' +
      '  </linearGradient>' +
      '  <radialGradient id="fogGrad"><stop offset="0%" stop-color="#EFE6D3" stop-opacity=".95"/><stop offset="100%" stop-color="#EFE6D3" stop-opacity="0"/></radialGradient>' +
      '  <filter id="inkBlur"><feGaussianBlur stdDeviation="3"/></filter>' +
      '</defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="url(#landGrad)"/>' +
      /* 海 */
      '<path d="M0 470 Q120 430 200 470 T430 500 Q520 520 610 560 L610 620 L0 620 Z" fill="#DCE7E6" opacity=".55"/>' +
      '<path d="M760 420 Q860 400 1000 440 L1000 620 L640 620 Q700 500 760 420 Z" fill="#DCE7E6" opacity=".45"/>' +
      /* 黄河 */
      '<path d="M300 60 Q380 140 340 200 Q300 260 400 300 Q500 340 560 300 Q620 260 700 300 Q780 340 860 330" fill="none" stroke="#9DAFAE" stroke-width="5" opacity=".65" stroke-linecap="round"/>' +
      /* 长江 */
      '<path d="M180 430 Q300 400 380 430 Q470 470 560 450 Q660 430 760 470 Q860 510 960 500" fill="none" stroke="#9DAFAE" stroke-width="5" opacity=".6" stroke-linecap="round"/>' +
      /* 山脉墨点 */
      '<g fill="#8A7E6D" opacity=".35">' +
      '  <path d="M330 150 l30 -34 l28 34 z"/><path d="M372 158 l24 -26 l22 26 z"/>' +
      '  <path d="M640 120 l28 -30 l26 30 z"/><path d="M700 250 l26 -28 l24 28 z"/>' +
      '  <path d="M240 300 l26 -28 l24 28 z"/><path d="M470 340 l26 -26 l22 26 z"/>' +
      '  <path d="M600 380 l24 -26 l22 26 z"/>' +
      '</g>' +
      '<text x="30" y="40" font-size="15" fill="#8A7E6D" opacity=".7" font-family="serif">盛 唐 行 迹 图</text>' +
      '<text x="30" y="62" font-size="10" fill="#8A7E6D" opacity=".6" font-family="serif">据《中国历史地图集》示意重绘 · 非精确比例</text>';
  }

  function routeSvg() {
    var routes = (Data.geo && Data.geo.routes) || [];
    var out = '';
    routes.forEach(function (r) {
      var a = placeById(r.from), b = placeById(r.to);
      if (!a || !b) return;
      var p1 = px(a), p2 = px(b);
      var done = isVisited(r.from) && isVisited(r.to);
      var mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2 - 18];
      out += '<path d="M' + p1[0] + ' ' + p1[1] + ' Q' + mid[0] + ' ' + mid[1] + ' ' + p2[0] + ' ' + p2[1] + '"' +
        ' fill="none" stroke="' + (done ? '#9C3B30' : '#8A7E6D') + '" stroke-width="' + (done ? 1.8 : 1) + '"' +
        ' stroke-dasharray="' + (done ? '0' : '5 6') + '" opacity="' + (done ? .75 : .35) + '"/>';
    });
    return out;
  }

  function nodeSvg(p) {
    var pt = px(p);
    var visited = isVisited(p.id);
    var sel = selected === p.id;
    return '' +
      '<g class="map-node" data-place="' + p.id + '" transform="translate(' + pt[0] + ',' + pt[1] + ')" tabindex="0" role="button" aria-label="' + U.esc(p.tang) + '">' +
      (sel ? '<circle r="16" fill="none" stroke="#9C3B30" stroke-width="1" opacity=".6"/>' : '') +
      '<circle class="dot" r="' + (sel ? 7 : 5.5) + '" fill="' + (visited ? '#9C3B30' : '#F6EFDF') + '" stroke="' + (visited ? '#9C3B30' : '#8A7E6D') + '" stroke-width="1.4"/>' +
      '<text x="10" y="4" font-size="12.5" fill="' + (visited ? '#241F1A' : '#8A7E6D') + '"' +
      ' style="paint-order:stroke;stroke:#F3E9D6;stroke-width:3px;stroke-linejoin:round">' + U.esc(p.tang) + '</text>' +
      '</g>';
  }

  function fogSvg() {
    var out = '';
    Data.places.forEach(function (p) {
      if (isVisited(p.id)) return;
      var pt = px(p);
      out += '<circle class="fog-mask" cx="' + pt[0] + '" cy="' + pt[1] + '" r="64" fill="url(#fogGrad)"/>';
    });
    return out;
  }

  /* ── 土地公面板 ── */
  function godLine(p) {
    var lines = [
      '啪——嚏！这地方的风，还是这个味儿。',
      '嚏！莫催莫催，罗盘还没稳住。',
      '嚏——好，好，到了。你脚下这块土，唐时叫' + p.tang + '。'
    ];
    return lines[(p.tang.length + p.tang.charCodeAt(0)) % lines.length];
  }

  function renderSide(p) {
    var side = U.$('#mapSide');
    if (!p) {
      side.innerHTML = '<h3>土地公 · 阿土</h3>' +
        '<p class="ms-sub">拄杖，背罗盘，爱喝一口，怕李白劝酒。</p>' +
        '<p>「啪——嚏！」白胡子老头从土里冒出来，先是一张舆图拍在你面前，' +
        '「图上红线是你走过的。雾里的地方，得自己走过去，别拿眼珠子走。」</p>' +
        '<p class="hint">已行 ' + State.get().places.length + ' / ' + Data.places.length + ' 处。点击图上的地名，老朽给你讲古今。</p>' +
        '<div class="ms-actions">' +
        '  <button class="btn ghost small" id="sideGame">舆图考校</button>' +
        '  <button class="btn ghost small" id="sideTalk">唠两句</button>' +
        '</div>';
      var g = U.$('#sideGame');
      if (g) g.addEventListener('click', function () { global.Games.pick(); });
      var tk = U.$('#sideTalk');
      if (tk) tk.addEventListener('click', function () {
        if (!global.Dialogue || !global.Dialogue.playRandom({} )) U.toast('风里没人应声');
      });
      return;
    }
    var visited = isVisited(p.id);
    var realms = Data.realmsOfPlace(p.id);
    var sqs = Data.sidequestsOfPlace(p.id);
    var html = '' +
      '<h3>' + U.esc(p.tang) + ' <span style="font-size:13px;color:var(--ink-3)">今 ' + U.esc(p.modern) + '</span></h3>' +
      '<p class="ms-sub">' + U.esc([p.dao, p.zhou, p.role].filter(Boolean).join(' · ')) + '</p>' +
      '<p style="font-family:var(--font-kai)">「' + U.esc(godLine(p)) + '」</p>' +
      '<dl>' +
      '  <dt>山川</dt><dd>' + U.esc((p.mountains || []).join('、') || '—') + '</dd>' +
      '  <dt>驿路</dt><dd>' + U.esc((p.routes || []).join('、') || '—') + '</dd>' +
      '  <dt>物产</dt><dd>' + U.esc((p.products || []).join('、') || '—') + '</dd>' +
      '  <dt>关隘</dt><dd>' + U.esc(p.pass || '—') + '</dd>' +
      '  <dt>相关诗</dt><dd>' + U.esc(p.poem || '—') + '</dd>' +
      '</dl>' +
      '<div class="ms-actions">' +
      (realms.length ? realms.map(function (r) {
        return '<button class="btn small" data-realm="' + r.id + '">' +
          (r.entry || '驻足') + ' · ' + U.esc(r.name) + '</button>';
      }).join('') : '') +
      (sqs.length ? sqs.map(function (s) {
        return '<button class="btn ghost small" data-sq="' + s.id + '">支线 · ' + U.esc(s.name) + '</button>';
      }).join('') : '') +
      '<button class="btn ghost small" data-go="' + p.id + '">走到这里</button>' +
      '<button class="btn ghost small" data-games="1">考校舆图</button>' +
      '<button class="btn ghost small" data-talk="' + p.id + '">唠两句</button>' +
      '</div>' +
      '<div class="ms-stories">' +
      ((p.stories || []).slice(0, 3).map(function (s) {
        return '<div class="ms-story"><b>' + U.esc(s.title) + '</b>' +
          '<p>' + U.esc(s.text.length > 150 ? s.text.slice(0, 150) + '…' : s.text) + '</p>' +
          '<button class="linkish" data-story="' + U.esc(s.title) + '">读全</button></div>';
      }).join('') || '') +
      '</div>';
    side.innerHTML = html;

    U.$$('#mapSide [data-realm]').forEach(function (b) {
      b.addEventListener('click', function () { global.Realm.enter(b.dataset.realm); });
    });
    U.$$('#mapSide [data-sq]').forEach(function (b) {
      b.addEventListener('click', function () { global.Tools.openSidequest(b.dataset.sq); });
    });
    U.$$('#mapSide [data-games]').forEach(function (b) {
      b.addEventListener('click', function () { global.Games.pick(); });
    });
    U.$$('#mapSide [data-talk]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!global.Dialogue || !global.Dialogue.playRandom({ place: b.dataset.talk })) U.toast('此处无人说话');
      });
    });
    U.$$('#mapSide [data-go]').forEach(function (b) {
      b.addEventListener('click', function () { jumpToPlace(b.dataset.go); });
    });
    U.$$('#mapSide [data-story]').forEach(function (b) {
      b.addEventListener('click', function () {
        var s = (p.stories || []).filter(function (x) { return x.title === b.dataset.story; })[0];
        if (!s) return;
        U.modal({
          title: s.title,
          body: '<p>' + U.esc(s.text) + '</p>' +
            '<p class="hint">' + U.esc(p.tang + ' · ' + p.modern) + '</p>',
          actions: [{ text: '合卷', kind: 'primary' }]
        });
      });
    });
  }

  /* 走到该地：跳到该地所属的第一章 */
  function jumpToPlace(placeId) {
    var ch = Data.chapters.filter(function (c) { return c.place === placeId; })[0];
    if (!ch) {
      U.toast('这条路上还没有写下的章回');
      return;
    }
    global.App.toGame(ch.id);
  }

  /* ── 渲染 ── */
  M.render = function () {
    var box = U.$('#mapSvgBox');
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="盛唐行迹图">' +
      baseSvg() + routeSvg() +
      Data.places.map(nodeSvg).join('') +
      fogSvg() +
      '</svg>';
    box.innerHTML = svg;
    U.$$('.map-node', box).forEach(function (g) {
      function pick() {
        selected = g.dataset.place;
        Audio.play('click');
        M.render();
      }
      g.addEventListener('click', pick);
      g.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
      });
    });
    renderSide(selected ? Data.place(selected) : null);
  };

  M.show = function () {
    M.render();
    global.App.screen('map');
  };

  M.init = function () {
    U.$('#mapBackBtn').addEventListener('click', function () {
      if (State.get().pageId) global.App.screen('game');
      else global.App.toToc();
    });
    U.$('#mapGameBtn').addEventListener('click', function () { global.Games.pick(); });
  };

  global.MapView = M;
})(window);
