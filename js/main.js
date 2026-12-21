/* main.js — 启动、屏幕路由、目录、工具栏 */
(function (global) {
  'use strict';

  var App = {};
  var screens = {};

  function cache() {
    screens.cover = U.$('#coverScreen');
    screens.toc = U.$('#tocScreen');
    screens.game = U.$('#gameScreen');
    screens.map = U.$('#mapScreen');
    screens.origin = U.$('#originScreen');
    screens.library = U.$('#libraryScreen');
  }

  App.screen = function (name) {
    Object.keys(screens).forEach(function (k) {
      screens[k].hidden = (k !== name);
    });
    document.body.dataset.screen = name;
    if (name !== 'game') {
      U.closeDrawer();
      var mp = U.$('#marginPanel');
      if (mp) mp.classList.remove('open');
    }
  };

  var REGISTRY = { campaigns: [] };

  function fetchRegistry() {
    return fetch('data/campaigns/index.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : { campaigns: [] }; })
      .then(function (j) { REGISTRY = j || { campaigns: [] }; return REGISTRY; })
      .catch(function () { REGISTRY = { campaigns: [] }; return REGISTRY; });
  }

  function registryIds() {
    return (REGISTRY.campaigns || []).map(function (c) { return c.id; });
  }

  /* 只承认注册表中存在的篇目 id；非法或缺失一律回落 sushi */
  function resolveCampaignId() {
    var id = '';
    try { id = new URLSearchParams(global.location.search).get('campaign') || ''; } catch (e) {}
    if (id && registryIds().indexOf(id) >= 0) return id;
    try { id = localStorage.getItem('xingji.library.last') || ''; } catch (e) {}
    if (id && registryIds().indexOf(id) >= 0) return id;
    return 'sushi';
  }

  function applyCampaign() {
    var c = Data.campaign;
    document.body.dataset.campaign = c.id;
    document.title = c.title || c.name || '择一卷，入一生';
    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.content = c.coverSub || c.description || '';
    var kicker = U.$('#coverKicker');
    if (kicker) kicker.textContent = c.kicker || ('一卷 · ' + (c.name || ''));
    var t = c.coverTitle || {};
    U.$('#coverTitle').innerHTML = '<span>' + U.esc(t.leadA || c.name || '') + '</span>' +
      (t.join ? '<em>' + U.esc(t.join) + '</em>' : '') +
      (t.leadB ? '<span>' + U.esc(t.leadB) + '</span>' : '') +
      (t.tail ? '<strong>' + U.esc(t.tail) + '</strong>' : '');
    U.$('#coverSub').textContent = c.coverSub || '';
    U.$('#coverFoot').textContent = c.coverFoot || '';
    U.$('#coverFoot').hidden = !c.coverFoot;
    var art = U.$('#coverCampaignArt');
    if (c.coverImage) {
      art.hidden = false;
      art.src = c.coverImage;
      art.alt = c.coverImageAlt || (c.title || '封面图');
      U.$('#coverScreen').classList.add('has-art');
    } else {
      art.hidden = true;
      art.removeAttribute('src');
      U.$('#coverScreen').classList.remove('has-art');
    }
    var quote = U.$('#coverQuote');
    quote.hidden = !c.coverQuote;
    quote.textContent = c.coverQuote || '';
    U.$('#tocTitle').textContent = '目 录 · ' + c.name;
    U.$('#tocTip').textContent = c.tocTip || '';
    U.$('#mapTitle').textContent = c.mapTitle || (c.title || '行迹图');
    U.$('#mapTip').textContent = c.mapTip || '';
    var mapSourceLine = U.$('#mapSourceLine');
    var mapSourceLink = U.$('#mapSourceLink');
    if (mapSourceLine && mapSourceLink) {
      var srcName = c.map && c.map.sourceName;
      var srcUrl = c.map && c.map.sourceUrl;
      if (srcName || srcUrl) {
        mapSourceLine.hidden = false;
        mapSourceLink.href = srcUrl || '#';
        mapSourceLink.textContent = srcName || srcUrl;
        if (!srcUrl) mapSourceLink.addEventListener('click', function (e) { e.preventDefault(); });
      } else {
        mapSourceLine.hidden = true;
      }
    }
    var whoBtn = U.$('#whoBtn');
    if (whoBtn) whoBtn.hidden = Data.protagonists().length < 2;
    Audio.setIntroTracks(c.introTracks || []);
    syncCoverMusic();
  }

  /* ── 篇目库：唯一数据源 data/campaigns/index.json ── */
  function libraryCardHtml(c) {
    var playable = c.status === 'playable';
    var art = c.coverImage
      ? '<span class="library-art"><img src="' + U.esc(c.coverImage) + '" alt="' + U.esc(c.title || c.name || '') + '" loading="lazy"></span>'
      : '<span class="library-art library-art-blank" aria-hidden="true"><i></i></span>';
    var meta = c.meta ? '<small>' + U.esc(c.meta) + '</small>' : '';
    var quote = c.quote ? '<i>' + U.esc(c.quote) + '</i>' : '';
    var foot = playable ? '<em>进入此卷 →</em>' : '<em class="planned-tag">筹备中</em>';
    var blurb = c.blurb && c.blurb !== '预留位' ? '<strong>' + U.esc(c.blurb) + '</strong>' : '<strong class="planned-blurb">预留卷位 · 尚未开卷</strong>';
    return '<button class="library-card ' + U.esc(c.id) + (playable ? '' : ' planned') +
      (c.id === Data.campaign.id ? ' current' : '') + '" type="button" data-campaign="' + U.esc(c.id) + '"' +
      (playable ? '' : ' disabled aria-disabled="true"') + '>' +
      art +
      '<span class="library-copy"><b>' + U.esc(c.name || c.id) + '</b>' +
      '<strong>' + U.esc(c.title || '') + '</strong>' +
      blurb + meta + quote + foot +
      '</span></button>';
  }

  function renderLibrary() {
    var grid = U.$('#libraryGrid');
    if (!grid) return;
    var list = REGISTRY.campaigns || [];
    if (!list.length) {
      grid.innerHTML = '<p class="library-loading">书卷目录暂缺（data/campaigns/index.json）。</p>';
      return;
    }
    grid.innerHTML = list.map(libraryCardHtml).join('');
    U.$$('.library-card', grid).forEach(function (card) {
      if (card.disabled || card.classList.contains('planned')) return;
      card.addEventListener('click', function () {
        Audio.play('page');
        App.switchCampaign(card.dataset.campaign);
      });
    });
    var note = U.$('#libraryNote');
    if (note && REGISTRY.note) note.textContent = REGISTRY.note;
  }

  App.toLibrary = function () {
    renderLibrary();
    App.screen('library');
    Audio.startIntro();
  };

  App.switchCampaign = function (id) {
    if (id === Data.campaign.id) { App.toCover(); return; }
    try { localStorage.setItem('xingji.library.last', id); } catch (e) {}
    global.location.href = global.location.pathname + '?campaign=' + encodeURIComponent(id);
  };

  function syncCoverMusic() {
    var b = U.$('#coverMusic');
    if (!b) return;
    var title = Audio.introTitle;
    var label = title ? ('开场曲：' + title) : '音乐开关';
    b.classList.toggle('muted', Audio.musicMuted);
    b.setAttribute('aria-pressed', Audio.musicMuted ? 'true' : 'false');
    b.setAttribute('aria-label', (Audio.musicMuted ? '取消静音 · ' : '静音 · ') + label);
    b.title = (Audio.musicMuted ? '取消静音' : '静音') + (title ? ' · ' + title : '');
  }

  /* ── 定籍：题目与文案全部来自 manifest.origin，后续篇目可各自出题 ── */
  var ORIGIN_STAT_NAME = { ti: '体魄', qian: '财力', shiming: '诗名' };
  function originQuestions() {
    return (Data.campaign && Data.campaign.origin && Data.campaign.origin.questions) || [];
  }
  function originConfirmText() {
    return (Data.campaign && Data.campaign.origin && Data.campaign.origin.confirmText) || '以此刻入卷';
  }
  var ORIGIN_MAX = { ti: 120, qian: 240, shiming: 120 };
  var originIdx = 0, originStats = null;

  App.startOrigin = function () {
    originIdx = 0;
    var base = (Data.campaign && Data.campaign.origin && Data.campaign.origin.base) || { ti: 30, qian: 40, shiming: 0 };
    originStats = { ti: base.ti || 0, qian: base.qian || 0, shiming: base.shiming || 0 };
    U.$('#originKicker').textContent = (Data.campaign.origin && Data.campaign.origin.kicker) || '定籍 · 五问';
    App.screen('origin');
    Audio.startIntro();
    renderOrigin();
  };

  function renderOrigin() {
    var questions = originQuestions();
    var q = questions[originIdx];
    if (!q) { renderOriginResult(); return; }
    U.$('#originTitle').textContent = q.q;
    U.$('#originSub').textContent = q.sub || ('第 ' + (originIdx + 1) + ' 问 · 共 ' + questions.length + ' 问');
    var box = U.$('#originOptions');
    box.innerHTML = '';
    q.opts.forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'origin-opt';
      var eff = Object.keys(o.e || {}).map(function (k) {
        var sign = o.e[k] > 0 ? '+' : '';
        return ORIGIN_STAT_NAME[k] + ' ' + sign + o.e[k];
      }).join(' · ');
      b.innerHTML = '<span>' + U.esc(o.t) + '</span><span class="eff">' + U.esc(eff) + '</span>';
      b.addEventListener('click', function () {
        Object.keys(o.e || {}).forEach(function (k) { originStats[k] += o.e[k]; });
        Audio.play('page');
        if (originIdx < questions.length - 1) { originIdx++; renderOrigin(); }
        else renderOriginResult();
      });
      box.appendChild(b);
    });
    U.$('#originDots').innerHTML = questions.map(function (_, i) {
      return '<i class="' + (i <= originIdx ? 'on' : '') + '"></i>';
    }).join('');
  }

  function renderOriginResult() {
    U.$('#originTitle').textContent = '此身已定';
    U.$('#originSub').textContent = '此后山高水长，皆由此身去走。';
    var tiers = Book.statTiers(originStats);
    U.$('#originOptions').innerHTML =
      '<div class="origin-stats">' + ['ti', 'qian', 'shiming'].map(function (k) {
        return '<div class="origin-stat" data-k="' + k + '"><span class="k">' + ORIGIN_STAT_NAME[k] + '</span>' +
          '<span class="track"><span class="fill" style="width:' + Math.max(0, Math.min(100, originStats[k] / ORIGIN_MAX[k] * 100)).toFixed(1) + '%"></span></span>' +
          '<span class="v">' + U.esc(tiers[k]) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="origin-actions"><button class="btn primary big" id="originGo" type="button">' + U.esc(originConfirmText()) + '</button></div>';
    U.$('#originDots').innerHTML = originQuestions().map(function () { return '<i class="on"></i>'; }).join('');
    U.$('#originGo').addEventListener('click', finishOrigin);
  }

  function finishOrigin() {
    var st = State.newState();
    st.stats = { ti: originStats.ti, qian: originStats.qian, shiming: originStats.shiming };
    State.migrateStats(st);
    State.set(st);
    State.save(0);
    var first = Data.chapter(Data.startChapter());
    App.toGame(Data.startChapter());
    U.toast('开始：' + (first ? [first.era, first.title].filter(Boolean).join('，') : Data.campaign.name));
  }

  App.toCover = function () {
    App.screen('cover');
    refreshContinue();
    Audio.startIntro();
    syncCoverMusic();
  };

  App.toToc = function () {
    renderToc();
    App.screen('toc');
  };

  App.toMap = function () {
    App.mapFrom = (document.body.dataset.screen || 'cover');
    App.screen('map');
    MapView.render();
  };

  App.toGame = function (chapterId, pageId) {
    var ch = Data.chapter(chapterId || State.get().chapterId);
    if (!ch) { App.toToc(); return; }
    var rec = pageId ? Data.page(pageId) : null;
    if (rec && rec.chapter.id !== ch.id) rec = null;
    if (!rec) {
      var cur = Data.page(State.get().pageId);
      if (cur && cur.chapter.id === ch.id) rec = cur;
    }
    App.screen('game');
    Audio.stopIntro();
    Book.open(ch.id, rec ? rec.page.id : null);
    Book.updateStatus();
    State.save(State.lastSlot());
  };

  /* ── 目录 ── */
  function renderToc() {
    var st = State.get();
    var body = U.$('#tocBody');
    var groups = {};
    Data.chapters.forEach(function (ch) {
      var key = ch.volume + ' · ' + ch.volumeTitle;
      (groups[key] = groups[key] || []).push(ch);
    });
    body.innerHTML = Object.keys(groups).map(function (k) {
      return '<div class="toc-volume"><h3>' + U.esc(k) + '</h3><div class="toc-list">' +
        groups[k].map(function (ch) {
          var seen = st.visited.indexOf((ch.pages[0] || {}).id) >= 0 ||
            st.visited.some(function (pid) { return pid.indexOf(ch.id) === 0; });
          var pl = Data.place(ch.place);
          return '<button class="toc-item' + (seen ? '' : ' locked') + '" data-ch="' + ch.id + '">' +
            '<span class="ti-no">' + U.esc((ch.no || '') + (ch.line ? ' · ' + ch.line : '')) + (seen ? '' : ' · 未至') + '</span>' +
            '<span class="ti-title">' + U.esc(ch.title) + '</span>' +
            '<span class="ti-meta">' + U.esc([ch.era, ch.date, pl ? (pl.hist || pl.name) : ''].filter(Boolean).join(' · ')) + '</span>' +
            (ch.id === State.get().chapterId ? '<span class="ti-badge">当前</span>' : '') +
            '</button>';
        }).join('') +
        '</div></div>';
    }).join('');
    U.$$('.toc-item', body).forEach(function (b) {
      b.addEventListener('click', function () {
        Audio.play('page');
        App.toGame(b.dataset.ch);
      });
    });
  }

  function refreshContinue() {
    var btn = U.$('#continueBtn');
    if (!btn) return;
    var has = State.hasSlot(State.lastSlot()) || State.hasSlot(0);
    btn.hidden = !has;
    if (has) {
      var info = State.slotInfo(State.lastSlot()) || State.slotInfo(0);
      if (info) btn.textContent = '续读 · ' + info.chapter;
    }
  }

  /* ── 事件 ── */
  function bind() {
    var cm = U.$('#coverMusic');
    if (cm) cm.addEventListener('click', function () {
      Audio.resume();
      Audio.toggleMusic();
      syncCoverMusic();
    });
    U.$('#startBtn').addEventListener('click', function () {
      Audio.resume();
      Audio.play('page');
      if (State.hasSlot(State.lastSlot()) || State.hasSlot(0)) {
        U.confirm({ title: '开新卷', desc: '从定籍重新开始，当前篇进度会被覆盖（书签保留）。', okText: '开新卷' })
          .then(function (ok) { if (ok) App.startOrigin(); });
      } else {
        App.startOrigin();
      }
    });

    U.$('#continueBtn').addEventListener('click', function () {
      Audio.resume();
      if (State.load(State.lastSlot()) || State.load(0)) {
        App.toGame();
      } else {
        U.toast('书签是空的');
      }
    });

    U.$('#creditBtn').addEventListener('click', function () {
      var defaultCredit = '<p>《苏东坡的美食地图》中苏轼诗文均取自公版可靠点校本（中华书局《苏轼诗集》《苏轼文集》《东坡乐府》等）；' +
        '饮食条目逐条标注来源、引文与证据类型，传说与宋人笔记只作轶事层，不写成现代史学意义上的确定事实。</p>' +
        '<p>人物立绘、水墨美术与北宋地图均为本作原创重绘（含 AI 辅助绘制），不扫描、不热链无权历史地图；' +
        '地图政权形势参考谭其骧主编《中国历史地图集》第六册及 jiangshan-map（公元1038年）公开项目。</p>' +
        '<p class="hint">音效由 WebAudio 实时合成；背景音乐与字体遵循其随附授权。</p>';
      U.modal({
        title: '版权与考据 · ' + Data.campaign.name,
        body: Data.campaign.creditHtml || defaultCredit,
        actions: [{ text: '知道了', kind: 'primary' }]
      });
    });

    U.$('#libraryBtn').addEventListener('click', App.toLibrary);
    var coverMap = U.$('#coverMapBtn');
    if (coverMap) coverMap.addEventListener('click', function () {
      Audio.resume();
      App.toMap();
    });
    U.$('#tocLibraryBtn').addEventListener('click', App.toLibrary);
    U.$('#libraryBackBtn').addEventListener('click', App.toCover);

    U.$('#tocBackBtn').addEventListener('click', App.toCover);
    U.$('#tocMapBtn').addEventListener('click', App.toMap);
    U.$('#tocBtn').addEventListener('click', App.toToc);

    U.$$('#toolbar button').forEach(function (b) {
      b.addEventListener('click', function () {
        Audio.resume();
        Audio.play('click');
        var t = b.dataset.tool;
        if (t === 'map') { App.toMap(); return; }
        if (t === 'bag') Tools.bag();
        else if (t === 'poems') Tools.poems();
        else if (t === 'foods') Tools.foods();
        else if (t === 'people') Tools.people();
        else if (t === 'endings') Tools.endings();
        else if (t === 'save') Tools.save();
        else if (t === 'settings') Tools.settings();
      });
    });

    U.$('#whoBtn').addEventListener('click', function () {
      var st = State.get();
      var list = Data.protagonists();
      var index = list.indexOf(st.who);
      st.who = list[(index + 1) % list.length];
      Book.render(0);
      Book.updateStatus();
      U.toast('视角：' + Data.personName(st.who));
      Audio.play('click');
    });

    /* 目录里也放一个返回 */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var ov = U.$('#endingOverlay');
      if (ov && !ov.hidden) { ov.hidden = true; return; }
    });

    /* 首次交互解锁音频 */
    var unlocked = false;
    document.addEventListener('pointerdown', function () {
      if (unlocked) return;
      unlocked = true;
      Audio.resume();
      var s = State.settings();
      if (s.audio) Audio.setEnabled(true);
      if (s.ambient) Audio.ambient(true);
    }, { once: true });
  }

  function applySettings() {
    var s = State.settings();
    document.documentElement.setAttribute('data-theme', s.theme === 'night' ? 'night' : 'light');
    Audio.setEnabled(s.audio !== false);
    if (s.ambient) Audio.ambient(true);
  }

  App.boot = function () {
    if (App._booted) return;
    App._booted = true;
    cache();
    fetchRegistry().then(function () {
      var campaignId = resolveCampaignId();
      return Data.load(campaignId);
    }).then(function () {
      try { localStorage.setItem('xingji.library.last', Data.campaign.id); } catch (e) {}
      applySettings();
      applyCampaign();
      Book.init();
      Realm.init();
      MapView.init();
      bind();
      renderToc();
      refreshContinue();
      U.$('#bootScreen').hidden = true;
      App.screen('cover');
      Audio.startIntro();
      syncCoverMusic();
      var info = Data.totalCounts();
      console.log('[择一卷入一生] 数据载入：', info);
    }).catch(function (err) {
      U.$('#bootScreen').innerHTML =
        '<p style="max-width:32em;line-height:2;text-align:center">书页没翻开：' + U.esc(err.message) +
        '<br><br>若你是直接双击打开 index.html，请改用本地服务器，例如：<br>' +
        '<code style="font-family:monospace">python3 -m http.server 8000</code><br>' +
        '再访问 http://localhost:8000/</p>';
    });
  };

  global.App = App;
  document.addEventListener('DOMContentLoaded', App.boot);
})(window);
