/* map.js — 篇目舆图（原创底图 + 地点朱印 + 路线层 + 食单图层）
   所有底图尺寸、坐标、来源、路线均来自 manifest.map 与 places[].map，
   引擎不内置任何篇目专属坐标或兜底网址。 */
(function (global) {
  'use strict';

  var M = {};
  var selected = null;
  var scale = 1;
  var userZoomed = false;

  function plateCfg() {
    var cfg = (Data.campaign && Data.campaign.map) || {};
    return {
      w: cfg.width || 1200,
      h: cfg.height || 800,
      src: cfg.src || '',
      alt: cfg.alt || ((Data.campaign && Data.campaign.title) || '行迹图'),
      pins: cfg.pins || {},
      routes: cfg.routes || []
    };
  }

  function placeById(id) { return Data.place(id); }
  function isVisited(id) { return State.get().places.indexOf(id) >= 0; }

  /* 坐标：places[].map 归一化坐标（0—1）优先；manifest.map.pins 像素坐标可覆盖 */
  function pinXY(id) {
    var cfg = plateCfg();
    if (cfg.pins[id]) return cfg.pins[id];
    var p = Data.place(id);
    if (p && p.map && typeof p.map.x === 'number' && typeof p.map.y === 'number') {
      return [p.map.x * cfg.w, p.map.y * cfg.h];
    }
    return null;
  }
  function pinStyle(id) {
    var cfg = plateCfg();
    var p = pinXY(id);
    if (!p) return null;
    return 'left:' + (p[0] / cfg.w * 100).toFixed(3) + '%;top:' + (p[1] / cfg.h * 100).toFixed(3) + '%';
  }

  function foodAgg() {
    var agg = {};
    Data.foods.forEach(function (f) {
      if (!f.place) return;
      var a = agg[f.place] || (agg[f.place] = { total: 0, recorded: 0, tasted: 0, ids: [] });
      a.total++;
      a.ids.push(f.id);
      var st = State.get();
      if ((st.foods || []).indexOf(f.id) >= 0) a.recorded++;
      if ((st.foodLog || []).some(function (l) { return l.foodId === f.id && l.action !== 'seen'; })) a.tasted++;
    });
    return agg;
  }

  /* ── 地点面板 ── */
  function placeIntro(p) {
    if (p.intro) return p.intro;
    var mountains = (p.mountains || []).slice(0, 2).join('、');
    var routes = (p.routes || []).slice(0, 2).join('、');
    return p.hist + '以' + (mountains || '本地山川') + '为形胜，' + (routes || '四方驿路') + '在此相接，' + (p.role || '州郡行旅') + '的烟火与人事聚散其间。';
  }

  function adminText(p) {
    if (p.admin) return p.admin;
    return [p.lu, p.zhou, p.jun, p.dao].filter(Boolean).join(' · ') || '—';
  }

  function factsHtml(p) {
    return '<dl class="pd-facts">' +
      '<dt>今名</dt><dd>' + U.esc(p.modern || '—') + '</dd>' +
      '<dt>建制</dt><dd>' + U.esc(adminText(p)) + '</dd>' +
      '<dt>山川</dt><dd>' + U.esc((p.mountains || []).join('、') || '—') + '</dd>' +
      '<dt>水路</dt><dd>' + U.esc((p.waters || p.routes || []).join('、') || '—') + '</dd>' +
      '<dt>物产</dt><dd>' + U.esc((p.products || []).join('、') || '—') + '</dd>' +
      '<dt>相关人物</dt><dd>' + U.esc((p.people || []).map(function (id) { return Data.personName(id); }).join('、') || '—') + '</dd>' +
      '<dt>相关诗文</dt><dd>' + U.esc((p.poems || (p.poem ? [p.poem] : [])).map(function (id) {
        var pm = Data.poem(id); return pm ? pm.title : id;
      }).join('、') || '—') + '</dd>' +
      (p.source ? '<dt>资料来源</dt><dd class="pd-source">' + U.esc(p.source) + (p.certainty ? '（' + U.esc(p.certainty) + '）' : '') + '</dd>' : '') +
      '</dl>';
  }

  function placeDetail(p) {
    var visited = isVisited(p.id);
    var realms = Data.realmsOfPlace(p.id);
    var sqs = Data.sidequestsOfPlace(p.id);
    var foods = Data.foodsOfPlace(p.id);
    var stories = p.stories || [];
    var actions = [];
    realms.forEach(function (r) {
      actions.push({ text: (r.entry || '驻足') + ' · ' + r.name, kind: 'primary', onClick: function () { global.Realm.enter(r.id); } });
    });
    sqs.forEach(function (s) {
      actions.push({ text: '支线 · ' + s.name, kind: 'ghost', onClick: function () { global.Tools.openSidequest(s.id); } });
    });
    if (foods.length) {
      actions.push({
        text: '食货志 · ' + foods.length + ' 味', kind: 'ghost',
        onClick: function () {
          if (foods.length === 1 && global.Tools.openFood) global.Tools.openFood(foods[0].id);
          else global.Tools.foods(p.id);
        }
      });
    }
    var chapter = (Data.chapters || []).filter(function (c) { return c.place === p.id; })[0];
    if (chapter) actions.push({ text: '走到这里', kind: 'ghost', onClick: function () { jumpToPlace(p.id); } });
    actions.push({ text: '合上', kind: 'primary' });

    U.modal({
      title: p.hist + (p.modern ? ' · 今 ' + p.modern : ''),
      body: '<div class="place-detail">' +
        '<p class="pd-lead">「' + U.esc(placeIntro(p)) + '」</p>' +
        '<p class="pd-state ' + (visited ? 'on' : '') + '">' + (visited ? '已行此处' : '尚未走到') + '</p>' +
        factsHtml(p) +
        (stories.length ? '<div class="pd-stories"><h5>旧事</h5>' + stories.map(function (s) {
          return '<div class="pd-story"><b>' + U.esc(s.title) + '</b><p>' + U.esc(s.text) + '</p></div>';
        }).join('') + '</div>' : '') +
        '</div>',
      actions: actions
    });
  }

  function renderSide(p) {
    var side = U.$('#mapSide');
    if (!p) {
      var guide = (Data.campaign && Data.campaign.map && Data.campaign.map.guide) || {
        name: '守卷人',
        sub: '展图卷，考地名，记食单。',
        intro: '「图上朱印，点一个，便讲一处的山川、人物与食货。印色淡的，是还未走到的地方。」'
      };
      side.innerHTML = '<h3>' + U.esc(guide.name) + '</h3>' +
        '<p class="ms-sub">' + U.esc(guide.sub) + '</p>' +
        '<p>' + U.esc(guide.intro) + '</p>' +
        '<p class="hint">已行 ' + State.get().places.length + ' / ' + Data.places.length + ' 处；食货 ' + (State.get().foods || []).length + ' / ' + Data.foods.length + ' 条。</p>' +
        '<div class="ms-actions">' +
        (Data.names.length ? '  <button class="btn ghost small" id="sideGame">舆图考校</button>' : '') +
        '  <button class="btn ghost small" id="sideFoods">翻开食货志</button>' +
        '</div>';
      var g = U.$('#sideGame');
      if (g) g.addEventListener('click', function () { global.Games.pick(); });
      var f = U.$('#sideFoods');
      if (f) f.addEventListener('click', function () { global.Tools.foods(); });
      return;
    }
    var visited = isVisited(p.id);
    var realms = Data.realmsOfPlace(p.id);
    var sqs = Data.sidequestsOfPlace(p.id);
    var foods = Data.foodsOfPlace(p.id);
    side.innerHTML = '' +
      '<h3>' + U.esc(p.hist) + ' <span style="font-size:13px;color:var(--ink-3)">今 ' + U.esc(p.modern || '') + '</span></h3>' +
      '<p class="ms-sub">' + U.esc(adminText(p)) + '</p>' +
      '<p style="font-family:var(--font-kai)">「' + U.esc(placeIntro(p)) + '」</p>' +
      factsHtml(p) +
      '<div class="ms-actions">' +
      '<button class="btn small" data-detail="' + p.id + '">详细讲解</button>' +
      (realms.length ? realms.map(function (r) {
        return '<button class="btn ghost small" data-realm="' + r.id + '">' + (r.entry || '驻足') + ' · ' + U.esc(r.name) + '</button>';
      }).join('') : '') +
      (sqs.length ? sqs.map(function (s) {
        return '<button class="btn ghost small" data-sq="' + s.id + '">支线 · ' + U.esc(s.name) + '</button>';
      }).join('') : '') +
      (foods.length ? '<button class="btn ghost small" data-foods="' + p.id + '">食货 · ' + foods.length + ' 味</button>' : '') +
      '<button class="btn ghost small" data-go="' + p.id + '">走到这里</button>' +
      (Data.names.length ? '<button class="btn ghost small" data-games="1">考校舆图</button>' : '') +
      '</div>' +
      '<p class="hint" style="margin-top:10px">' + (visited ? '此处已行，印色为实。' : '此处尚未走到，印色为淡。') + '</p>';

    U.$$('#mapSide [data-detail]').forEach(function (b) {
      b.addEventListener('click', function () { placeDetail(placeById(b.dataset.detail)); });
    });
    U.$$('#mapSide [data-realm]').forEach(function (b) {
      b.addEventListener('click', function () { global.Realm.enter(b.dataset.realm); });
    });
    U.$$('#mapSide [data-sq]').forEach(function (b) {
      b.addEventListener('click', function () { global.Tools.openSidequest(b.dataset.sq); });
    });
    U.$$('#mapSide [data-foods]').forEach(function (b) {
      b.addEventListener('click', function () {
        var list = Data.foodsOfPlace(b.dataset.foods);
        if (list.length === 1 && global.Tools.openFood) global.Tools.openFood(list[0].id);
        else global.Tools.foods(b.dataset.foods);
      });
    });
    U.$$('#mapSide [data-games]').forEach(function (b) {
      b.addEventListener('click', function () { global.Games.pick(); });
    });
    U.$$('#mapSide [data-go]').forEach(function (b) {
      b.addEventListener('click', function () { jumpToPlace(b.dataset.go); });
    });
  }

  function jumpToPlace(placeId) {
    var ch = Data.chapters.filter(function (c) { return c.place === placeId; })[0];
    if (!ch) { U.toast('这条路上还没有写下的章回'); return; }
    global.App.toGame(ch.id);
  }

  function dotHtml(p) {
    var style = pinStyle(p.id);
    if (!style) return '';
    var visited = isVisited(p.id);
    var realms = Data.realmsOfPlace(p.id);
    var sqs = Data.sidequestsOfPlace(p.id);
    var label = p.hist + (p.modern ? ' · 今 ' + p.modern : '') +
      (realms.length ? ' · 诗境 ' + realms.length + ' 处' : '') +
      (sqs.length ? ' · 支线 ' + sqs.length + ' 条' : '');
    var name = p.short || String(p.hist || '').replace(/[（(].*$/, '').slice(0, 3);
    return '<button type="button" class="map-dot' + (visited ? '' : ' upcoming') +
      (selected === p.id ? ' sel' : '') + '" data-place="' + p.id + '" style="' + style + '"' +
      ' title="' + U.esc(label) + '" aria-label="' + U.esc(label) + '">' +
      '<span class="map-dot-label">' + name.split('').map(function (c) { return '<i>' + U.esc(c) + '</i>'; }).join('') + '</span>' +
      '</button>';
  }

  /* 路线层：有据可画实线，仅起讫可考画虚线（route.dash）并注明路线示意 */
  function routesHtml(cfg) {
    if (!cfg.routes || !cfg.routes.length) return '';
    var paths = cfg.routes.map(function (r) {
      var a = pinXY(r.from), b = pinXY(r.to);
      if (!a || !b) return '';
      var cls = 'map-route' + (r.dash ? ' dash' : '') + (r.kind ? ' route-' + r.kind : '');
      var title = r.label || (r.dash ? '路线示意' : '行旅路线');
      return '<line class="' + cls + '" x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) +
        '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '"><title>' + U.esc(title) + '</title></line>';
    }).join('');
    var hasDash = cfg.routes.some(function (r) { return r.dash; });
    return '<svg class="map-routes" viewBox="0 0 ' + cfg.w + ' ' + cfg.h + '" preserveAspectRatio="none" aria-hidden="true">' +
      paths + '</svg>' +
      (hasDash ? '<p class="map-route-legend"><i class="lg-solid"></i>有据路线　<i class="lg-dash"></i>路线示意（仅知起讫）</p>' : '');
  }

  function foodDotHtml(p, agg) {
    var style = pinStyle(p.id);
    if (!style || !agg) return '';
    var allRecorded = agg.recorded >= agg.total;
    var label = p.hist + ' · 食货 ' + agg.recorded + '/' + agg.total + ' 条';
    return '<button type="button" class="food-dot' + (allRecorded ? ' all' : '') +
      (agg.recorded ? ' recorded' : '') + (selected === p.id ? ' sel' : '') +
      '" data-foodplace="' + p.id + '" style="' + style + '" title="' + U.esc(label) + '" aria-label="' + U.esc(label) + '">' +
      '<span class="food-dot-icon">食</span><span class="food-dot-count">' + agg.recorded + '/' + agg.total + '</span></button>';
  }

  function foodLayerHtml() {
    var agg = foodAgg();
    return Data.places.map(function (p) { return foodDotHtml(p, agg[p.id]); }).join('');
  }

  function applyZoom() {
    var plate = U.$('.map-plate', U.$('#mapSvgBox'));
    if (plate) plate.style.width = (plateCfg().w * scale) + 'px';
    var z = U.$('#mapZoomVal');
    if (z) z.textContent = Math.round(scale * 100) + '%';
  }

  function fitScale() {
    var box = U.$('#mapSvgBox');
    scale = Math.min(1, Math.max(0.18, (box.clientWidth - 8) / plateCfg().w));
    userZoomed = false;
    applyZoom();
  }

  M.focusPlace = function (id) {
    selected = id;
    M.render();
    var b = U.$('.map-dot[data-place="' + id + '"]', U.$('#mapSvgBox'));
    if (b && b.scrollIntoView) b.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    var p = placeById(id);
    if (p) { renderSide(p); placeDetail(p); }
  };

  M.render = function () {
    var cfg = plateCfg();
    var box = U.$('#mapSvgBox');
    var foodOn = State.settings().mapFoodLayer === true;
    box.classList.toggle('food-on', foodOn);
    var base = cfg.src
      ? '<img class="map-base-img" src="' + cfg.src + '" alt="' + U.esc(cfg.alt) + '" draggable="false">'
      : '<div class="map-base-blank" aria-hidden="true"><span>本卷舆图待绘</span></div>';
    box.innerHTML =
      '<div class="map-zoom-ctl" id="mapZoomCtl">' +
      '<button type="button" id="mapZoomOut" aria-label="缩小">−</button>' +
      '<span id="mapZoomVal">100%</span>' +
      '<button type="button" id="mapZoomIn" aria-label="放大">＋</button>' +
      '<button type="button" id="mapZoomFit" aria-label="整图">整</button></div>' +
      '<div class="map-plate' + (foodOn ? ' food-layer-on' : '') + '">' +
      base +
      routesHtml(cfg) +
      Data.places.map(dotHtml).join('') +
      (foodOn ? foodLayerHtml() : '') +
      '</div>';

    U.$$('.map-dot', box).forEach(function (b) {
      b.addEventListener('click', function () {
        selected = b.dataset.place;
        Audio.play('click');
        U.$$('.map-dot', box).forEach(function (x) { x.classList.toggle('sel', x === b); });
        U.$$('.food-dot', box).forEach(function (x) { x.classList.remove('sel'); });
        var p = placeById(selected);
        renderSide(p);
        if (p) placeDetail(p);
      });
    });
    U.$$('.food-dot', box).forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var pid = b.dataset.foodplace;
        selected = pid;
        Audio.play('click');
        U.$$('.food-dot', box).forEach(function (x) { x.classList.toggle('sel', x === b); });
        U.$$('.map-dot', box).forEach(function (x) { x.classList.toggle('sel', x.dataset.place === pid); });
        var list = Data.foodsOfPlace(pid);
        renderSide(placeById(pid));
        if (list.length === 1 && global.Tools.openFood) global.Tools.openFood(list[0].id);
        else global.Tools.foods(pid);
      });
    });
    var zin = U.$('#mapZoomIn'), zout = U.$('#mapZoomOut'), zfit = U.$('#mapZoomFit');
    if (zin) zin.addEventListener('click', function () { userZoomed = true; scale = Math.min(3, scale * 1.2); applyZoom(); });
    if (zout) zout.addEventListener('click', function () { userZoomed = true; scale = Math.max(0.18, scale / 1.2); applyZoom(); });
    if (zfit) zfit.addEventListener('click', fitScale);
    box.onwheel = function (e) {
      if (!e.ctrlKey && Math.abs(e.deltaY) < 10) return;
      e.preventDefault();
      userZoomed = true;
      scale = Math.min(3, Math.max(0.18, scale * (e.deltaY < 0 ? 1.1 : 0.9)));
      applyZoom();
    };

    renderSide(selected ? placeById(selected) : null);
    fitScale();
  };

  M.toggleFoodLayer = function () {
    var next = !(State.settings().mapFoodLayer === true);
    State.setSettings({ mapFoodLayer: next });
    var btn = U.$('#mapFoodToggle');
    if (btn) {
      btn.classList.toggle('on', next);
      btn.setAttribute('aria-pressed', next ? 'true' : 'false');
      btn.textContent = '食单图层 · ' + (next ? '开' : '关');
    }
    M.render();
  };

  M.show = function () {
    M.render();
    global.App.screen('map');
  };

  M.init = function () {
    U.$('#mapBackBtn').addEventListener('click', function () {
      var from = global.App.mapFrom;
      if (from === 'cover') global.App.toCover();
      else if (from === 'game' || State.get().pageId) global.App.screen('game');
      else global.App.toToc();
    });
    var gameBtn = U.$('#mapGameBtn');
    if (gameBtn) {
      gameBtn.hidden = !Data.names.length;
      gameBtn.addEventListener('click', function () { global.Games.pick(); });
    }
    var foodBtn = U.$('#mapFoodToggle');
    if (foodBtn) {
      var on = State.settings().mapFoodLayer === true;
      foodBtn.classList.toggle('on', on);
      foodBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      foodBtn.textContent = '食单图层 · ' + (on ? '开' : '关');
      foodBtn.addEventListener('click', function () { Audio.play('click'); M.toggleFoodLayer(); });
    }
    global.addEventListener('resize', function () { if (!userZoomed && global.App && document.body.dataset.screen === 'map') fitScale(); });
  };

  global.MapView = M;
})(window);
