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

  function campaignFromLocation() {
    var id = '';
    try { id = new URLSearchParams(global.location.search).get('campaign') || ''; } catch (e) {}
    if (/^[a-z][a-z0-9-]*$/.test(id)) return id;
    try { id = localStorage.getItem('xingji.library.last') || ''; } catch (e) {}
    return /^[a-z][a-z0-9-]*$/.test(id) ? id : 'lidu';
  }

  function applyCampaign() {
    var c = Data.campaign;
    document.body.dataset.campaign = c.id;
    document.title = c.title;
    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.content = c.coverSub;
    U.$('.cover-kicker').textContent = c.kicker;
    var t = c.coverTitle;
    U.$('.cover-title').innerHTML = '<span>' + U.esc(t.leadA) + '</span><em>' + U.esc(t.join) + '</em><span>' + U.esc(t.leadB) + '</span><strong>' + U.esc(t.tail) + '</strong>';
    U.$('.cover-sub').textContent = c.coverSub;
    U.$('#coverFoot').textContent = c.coverFoot || '';
    U.$('#coverFoot').hidden = !c.coverFoot;
    var art = U.$('#coverCampaignArt');
    art.hidden = !c.coverImage;
    if (c.coverImage) art.src = c.coverImage;
    U.$('#coverScreen').classList.toggle('has-art', !!c.coverImage);
    U.$$('.cover-jojo').forEach(function (img) { img.hidden = !!c.coverImage; });
    var quote = U.$('#coverQuote');
    quote.hidden = !c.coverQuote;
    quote.textContent = c.coverQuote || '';
    U.$('#tocTitle').textContent = '目 录 · ' + c.name;
    U.$('.toc-tip').textContent = c.tocTip || '';
    U.$('#mapTitle').textContent = c.mapTitle || '行迹图';
    U.$('#mapTip').textContent = c.mapTip || '';
    var mapSourceLink = U.$('#mapSourceLink');
    if (mapSourceLink) {
      var mapSourceUrl = (c.map && c.map.sourceUrl) || 'https://map.cj-online.uk/?year=701&person=libai';
      mapSourceLink.href = mapSourceUrl;
      mapSourceLink.textContent = mapSourceUrl;
    }
    var whoBtn = U.$('#whoBtn');
    if (whoBtn) whoBtn.hidden = Data.protagonists().length < 2;
    Audio.setIntroTracks(c.introTracks);
    syncCoverMusic();
  }

  App.toLibrary = function () {
    U.$$('.library-card').forEach(function (card) {
      card.classList.toggle('current', card.dataset.campaign === Data.campaign.id);
    });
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
    b.classList.toggle('muted', Audio.musicMuted);
    b.setAttribute('aria-pressed', Audio.musicMuted ? 'true' : 'false');
    b.setAttribute('aria-label', (Audio.musicMuted ? '取消静音' : '静音') + '，开场曲：' + Audio.introTitle);
    b.title = (Audio.musicMuted ? '取消静音' : '静音') + ' · ' + Audio.introTitle;
  }

  /* ── 定籍：五问定初始三维 ── */
  var ORIGIN_STAT_NAME = { ti: '体魄', qian: '财力', shiming: '诗名' };
  var ORIGIN = [
    { q: '少年时，你多半在何处消磨？', sub: '第一问，定你的底子。', opts: [
      { t: '山野砍柴，脚力比同龄人好', e: { ti: 10 } },
      { t: '市集帮工，算账从不出错', e: { qian: 12 } },
      { t: '私塾墙外旁听，认字不少', e: { shiming: 10 } },
      { t: '随商队走南闯北，什么都见一点', e: { ti: 5, qian: 5 } }
    ] },
    { q: '囊中忽然有十贯钱，你先做什么？', sub: '钱怎么花，命就怎么长。', opts: [
      { t: '买一匹瘦马，先让脚省些力', e: { ti: 8 } },
      { t: '换好纸好墨，抄几卷诗', e: { shiming: 10 } },
      { t: '借给落难的同行人', e: { shiming: 6, qian: 4 } },
      { t: '缝进衣里，一文不动', e: { qian: 10 } }
    ] },
    { q: '有人当面笑你诗拙，你怎么办？', sub: '第三问，见你的气性。', opts: [
      { t: '当场拔剑，先让他把话咽回去', e: { ti: 10 } },
      { t: '回他一首，好丑由旁人评', e: { shiming: 12 } },
      { t: '请他喝酒，酒桌上把话说开', e: { qian: 6, shiming: 4 } },
      { t: '记下名字，日后再说', e: { shiming: 5, qian: 5 } }
    ] },
    { q: '远行千里，你最怕哪一样？', sub: '第四问，见你的软处。', opts: [
      { t: '盘缠不够，半路断了炊', e: { qian: 12 } },
      { t: '病倒途中，前不着村后不着店', e: { ti: 12 } },
      { t: '无人识我，写下的诗没人看', e: { shiming: 12 } },
      { t: '无友同行，夜里连个说话的人都没有', e: { qian: 5, shiming: 5 } }
    ] },
    { q: '你愿后世如何记你？', sub: '最后一问，定你的去处。', opts: [
      { t: '一个走得动、站得稳的人', e: { ti: 12 } },
      { t: '一个从不缺盘缠的人', e: { qian: 12 } },
      { t: '一个诗被人记住的人', e: { shiming: 12 } },
      { t: '一个一直在路上的人', e: { ti: 6, qian: 6 } }
    ] }
  ];
  var ORIGIN_MAX = { ti: 120, qian: 240, shiming: 120 };
  var originIdx = 0, originStats = null;

  App.startOrigin = function () {
    originIdx = 0;
    originStats = { ti: 30, qian: 40, shiming: 0 };
    App.screen('origin');
    Audio.startIntro();
    renderOrigin();
  };

  function renderOrigin() {
    var q = ORIGIN[originIdx];
    U.$('#originTitle').textContent = q.q;
    U.$('#originSub').textContent = q.sub;
    var box = U.$('#originOptions');
    box.innerHTML = '';
    q.opts.forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'origin-opt';
      var eff = Object.keys(o.e).map(function (k) { return ORIGIN_STAT_NAME[k] + ' +' + o.e[k]; }).join(' · ');
      b.innerHTML = '<span>' + U.esc(o.t) + '</span><span class="eff">' + U.esc(eff) + '</span>';
      b.addEventListener('click', function () {
        Object.keys(o.e).forEach(function (k) { originStats[k] += o.e[k]; });
        Audio.play('page');
        if (originIdx < ORIGIN.length - 1) { originIdx++; renderOrigin(); }
        else renderOriginResult();
      });
      box.appendChild(b);
    });
    U.$('#originDots').innerHTML = ORIGIN.map(function (_, i) {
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
          '<span class="track"><span class="fill" style="width:' + (originStats[k] / ORIGIN_MAX[k] * 100).toFixed(1) + '%"></span></span>' +
          '<span class="v">' + U.esc(tiers[k]) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="origin-actions"><button class="btn primary big" id="originGo" type="button">以此刻入唐</button></div>';
    U.$('#originDots').innerHTML = ORIGIN.map(function () { return '<i class="on"></i>'; }).join('');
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
            '<span class="ti-meta">' + U.esc([ch.era, ch.date, pl ? pl.tang : ''].filter(Boolean).join(' · ')) + '</span>' +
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
      var liduCredit = '<p>本作诗篇均取自公版《全唐诗》通行本；人物、对话、情节为原创戏说，' +
        '历史事实尽量落在批注、土地公与人物闲谈中，有争议处标「一说」，传说标「相传」。</p>' +
        '<p>人物立绘与水墨美术为本作定制（含 AI 辅助绘制），不直接嵌入影视剧照或现成游戏素材。</p>' +
        '<p>支线中，《西游记》《水浒传》《红楼梦》取公版原著人物与情节；' +
        '「未来漫游者小灵」为原创转译，不使用原作角色名与具体情节；' +
        '「灵兽会馆」篇中，无涯、风栖、汤圆、灵囊为原创设定；罗小黑按用户提供的参考风格重绘。</p>' +
        '<p class="hint">音效由 WebAudio 实时合成；诗境音乐来自用户提供的曲目，公开发布前请确认使用授权。</p>';
      U.modal({
        title: '版权与考据 · ' + Data.campaign.name,
        body: Data.campaign.creditHtml || liduCredit,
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
    U.$$('.library-card').forEach(function (card) {
      card.addEventListener('click', function () {
        Audio.play('page');
        App.switchCampaign(card.dataset.campaign);
      });
    });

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
    Data.load(campaignFromLocation()).then(function () {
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
      console.log('[盛唐行迹] 数据载入：', info);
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
