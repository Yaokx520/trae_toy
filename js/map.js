/* map.js — 唐舆图（底图 + 红点详解）与土地公 */
(function (global) {
  'use strict';

  var M = {};
  var selected = null;

  /* 底图：1600 × 983。点位优先取实测像素，新增地点可由 places.map 归一化坐标兜底。 */
  var PLATE = { w: 1600, h: 983, src: 'assets/map/tang-map.jpg?v=3' };

  var PINS = {
    suye: [45, 125],
    anxi: [247, 158],
    dunhuang: [580, 221],
    liangzhou: [782, 293],
    qinzhou: [842, 406],
    changan: [926, 407],
    huashan: [1010, 397],
    huanghe: [1063, 312],
    luoyang: [1095, 396],
    taiyuan: [978, 307],
    youzhou: [1240, 218],
    liangsong: [1121, 479],
    liangshan: [1149, 310],
    rencheng: [1180, 395],
    taishan: [1234, 310],
    sizhou: [1265, 395],
    yangzhou: [1370, 480],
    jinling: [1202, 481],
    xuancheng: [1215, 650],
    dangtu: [1287, 480],
    hangzhou: [1287, 566],
    shimen: [1300, 651],
    lushan: [1204, 565],
    jiangxia: [1120, 565],
    yueyang: [1128, 651],
    taoyuan: [950, 612],
    xiangjiang: [1043, 652],
    kuizhou: [949, 526],
    chengdu: [839, 577],
    jiangyou: [864, 492],
    jiange: [779, 492],
    jingmen: [1036, 567],
    anlu: [1036, 482],
    yuezhong: [1372, 566]
  };

  var MAP_LABEL = {
    suye: '碎叶', jiangyou: '江油', jingmen: '峡州', anlu: '安陆', changan: '长安',
    luoyang: '洛阳', liangsong: '汴宋', taishan: '泰山', yangzhou: '扬州', jinling: '金陵',
    xuancheng: '宣城', dangtu: '当涂', lushan: '庐山', jiangxia: '江夏', yueyang: '岳阳',
    kuizhou: '夔州', chengdu: '益州', qinzhou: '秦州', yuezhong: '越中', xiangjiang: '潭州',
    dunhuang: '沙州', liangshan: '梁山', huashan: '华山', huanghe: '风陵', shimen: '石门',
    taoyuan: '桃源', jiange: '剑阁', sizhou: '泗州', anxi: '安西', liangzhou: '凉州',
    taiyuan: '太原', youzhou: '幽州', hangzhou: '杭州', rencheng: '任城'
  };

  function placeById(id) { return Data.place(id); }
  function isVisited(id) { return State.get().places.indexOf(id) >= 0; }
  function pinXY(id) {
    if (PINS[id]) return PINS[id];
    var p = Data.place(id);
    if (p && p.map && typeof p.map.x === 'number' && typeof p.map.y === 'number') {
      return [p.map.x * PLATE.w, p.map.y * PLATE.h];
    }
    return null;
  }
  function pinStyle(id) {
    var p = pinXY(id);
    if (!p) return null;
    return 'left:' + (p[0] / PLATE.w * 100).toFixed(3) + '%;top:' + (p[1] / PLATE.h * 100).toFixed(3) + '%';
  }

  /* ── 土地公面板 ── */
  function placeIntro(p) {
    if (p.intro) return p.intro;
    var mountains = (p.mountains || []).slice(0, 2).join('、');
    var routes = (p.routes || []).slice(0, 2).join('、');
    return p.tang + '以' + (mountains || '本地山川') + '为形胜，' + (routes || '四方驿路') + '在此相接，' + (p.role || '城镇') + '的烟火与行旅聚散其间。';
  }

  function factsHtml(p) {
    return '<dl class="pd-facts">' +
      '<dt>今名</dt><dd>' + U.esc(p.modern || '—') + '</dd>' +
      '<dt>唐属</dt><dd>' + U.esc([p.dao, p.zhou].filter(Boolean).join(' · ') || '—') + '</dd>' +
      '<dt>山川</dt><dd>' + U.esc((p.mountains || []).join('、') || '—') + '</dd>' +
      '<dt>驿路</dt><dd>' + U.esc((p.routes || []).join('、') || '—') + '</dd>' +
      '<dt>物产</dt><dd>' + U.esc((p.products || []).join('、') || '—') + '</dd>' +
      '<dt>关隘</dt><dd>' + U.esc(p.pass || '—') + '</dd>' +
      '<dt>相关诗</dt><dd>' + U.esc(p.poem || '—') + '</dd>' +
      '</dl>';
  }

  /* 红点详解 */
  function placeDetail(p) {
    var visited = isVisited(p.id);
    var realms = Data.realmsOfPlace(p.id);
    var sqs = Data.sidequestsOfPlace(p.id);
    var stories = p.stories || [];
    var actions = [];
    realms.forEach(function (r) {
      actions.push({
        text: (r.entry || '驻足') + ' · ' + r.name, kind: 'primary',
        onClick: function () { global.Realm.enter(r.id); }
      });
    });
    sqs.forEach(function (s) {
      actions.push({
        text: '支线 · ' + s.name, kind: 'ghost',
        onClick: function () { global.Tools.openSidequest(s.id); }
      });
    });
    var chapter = (Data.chapters || []).filter(function (c) { return c.place === p.id; })[0];
    if (chapter) {
      actions.push({
        text: '走到这里', kind: 'ghost',
        onClick: function () { jumpToPlace(p.id); }
      });
    }
    actions.push({ text: '合上', kind: 'primary' });

    U.modal({
      title: p.tang + ' · 详解',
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
        name: '土地公 · 阿土',
        sub: '拄杖，背罗盘，爱喝一口，怕李白劝酒。',
        intro: '「图上朱印，点一个，老朽就从那地方钻出来给你讲。印色淡的，得自己走过去。」'
      };
      side.innerHTML = '<h3>' + U.esc(guide.name) + '</h3>' +
        '<p class="ms-sub">' + U.esc(guide.sub) + '</p>' +
        '<p>' + U.esc(guide.intro) + '</p>' +
        '<p class="hint">已行 ' + State.get().places.length + ' / ' + Data.places.length + ' 处。点图上朱印，听古今地名。</p>' +
        '<div class="ms-actions">' +
        (Data.names.length ? '  <button class="btn ghost small" id="sideGame">舆图考校</button>' : '') +
        '  <button class="btn ghost small" id="sideTalk">唠两句</button>' +
        '</div>';
      var g = U.$('#sideGame');
      if (g) g.addEventListener('click', function () { global.Games.pick(); });
      var tk = U.$('#sideTalk');
      if (tk) tk.addEventListener('click', function () {
        if (!global.Dialogue || !global.Dialogue.playRandom({})) U.toast('风里没人应声');
      });
      return;
    }
    var visited = isVisited(p.id);
    var realms = Data.realmsOfPlace(p.id);
    var sqs = Data.sidequestsOfPlace(p.id);
    side.innerHTML = '' +
      '<h3>' + U.esc(p.tang) + ' <span style="font-size:13px;color:var(--ink-3)">今 ' + U.esc(p.modern) + '</span></h3>' +
      '<p class="ms-sub">' + U.esc([p.dao, p.zhou, p.role].filter(Boolean).join(' · ')) + '</p>' +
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
    U.$$('#mapSide [data-games]').forEach(function (b) {
      b.addEventListener('click', function () { global.Games.pick(); });
    });
    U.$$('#mapSide [data-go]').forEach(function (b) {
      b.addEventListener('click', function () { jumpToPlace(b.dataset.go); });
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

  function dotHtml(p) {
    var style = pinStyle(p.id);
    if (!style) return '';
    var visited = isVisited(p.id);
    var realms = Data.realmsOfPlace(p.id);
    var sqs = Data.sidequestsOfPlace(p.id);
    var label = p.tang + ' · 今 ' + p.modern +
      (realms.length ? ' · 诗境 ' + realms.length + ' 处' : '') +
      (sqs.length ? ' · 支线 ' + sqs.length + ' 条' : '');
    var name = MAP_LABEL[p.id] || p.tang;
    return '<button type="button" class="map-dot' + (visited ? '' : ' upcoming') +
      (selected === p.id ? ' sel' : '') + '" data-place="' + p.id + '" style="' + style + '"' +
      ' title="' + U.esc(label) + '" aria-label="' + U.esc(label) + '">' +
      '<span class="map-dot-label">' + name.split('').map(function (c) {
        return '<i>' + U.esc(c) + '</i>';
      }).join('') + '</span>' +
      '</button>';
  }

  M.render = function () {
    var cfg = Data.campaign && Data.campaign.map;
    if (cfg) {
      PLATE = { w: cfg.width || PLATE.w, h: cfg.height || PLATE.h, src: cfg.src || PLATE.src };
      if (cfg.pins) PINS = cfg.pins;
      if (cfg.labels) MAP_LABEL = cfg.labels;
    }
    var box = U.$('#mapSvgBox');
    box.innerHTML = '<div class="map-plate">' +
      '<img src="' + PLATE.src + '" alt="唐代疆域与行迹图" draggable="false">' +
      Data.places.map(dotHtml).join('') +
      '</div>';
    U.$$('.map-dot', box).forEach(function (b) {
      b.addEventListener('click', function () {
        selected = b.dataset.place;
        Audio.play('click');
        U.$$('.map-dot', box).forEach(function (x) { x.classList.toggle('sel', x === b); });
        var p = placeById(selected);
        renderSide(p);
        if (p) placeDetail(p);
      });
    });
    renderSide(selected ? placeById(selected) : null);
    /* 窄屏或篇章指定时，自动把视野移到朱印所在区域，避免只看到底图角落 */
    if (global.requestAnimationFrame && (global.innerWidth <= 860 || (cfg && cfg.autoCenter))) {
      global.requestAnimationFrame(function () {
        var plate = box.querySelector('.map-plate');
        var pts = Data.places.map(function (p) { return pinXY(p.id); }).filter(Boolean);
        if (!plate || !pts.length) return;
        var cx = pts.reduce(function (a, p) { return a + p[0]; }, 0) / pts.length / PLATE.w;
        var cy = pts.reduce(function (a, p) { return a + p[1]; }, 0) / pts.length / PLATE.h;
        box.scrollLeft = Math.max(0, cx * plate.scrollWidth - box.clientWidth / 2);
        box.scrollTop = Math.max(0, cy * plate.scrollHeight - box.clientHeight / 2);
      });
    }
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
    gameBtn.hidden = !Data.names.length;
    gameBtn.addEventListener('click', function () { global.Games.pick(); });
  };

  global.MapView = M;
})(window);
