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

  function syncCoverMusic() {
    var b = U.$('#coverMusic');
    if (!b) return;
    b.classList.toggle('muted', Audio.musicMuted);
    b.setAttribute('aria-pressed', Audio.musicMuted ? 'true' : 'false');
    b.setAttribute('aria-label', (Audio.musicMuted ? '取消静音' : '静音') + '，开场曲：' + Audio.introTitle);
    b.title = (Audio.musicMuted ? '取消静音' : '静音') + ' · ' + Audio.introTitle;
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
    MapView.render();
    App.screen('map');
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
            '<span class="ti-no">' + U.esc(ch.no || '') + (seen ? '' : ' · 未至') + '</span>' +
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
      if (!State.hasSlot(State.lastSlot()) && !State.hasSlot(0)) {
        State.set(State.newState());
        State.save(0);
        App.toGame('v1c1');
        U.toast('开始：长安元年，碎叶的雪');
      } else {
        State.load(State.lastSlot());
        App.toGame();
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
      U.modal({
        title: '版权与考据',
        body: '<p>本作诗篇均取自公版《全唐诗》通行本；人物、对话、情节为原创戏说，' +
          '历史事实尽量落在批注、土地公与人物闲谈中，有争议处标「一说」，传说标「相传」。</p>' +
          '<p>人物立绘与水墨美术为本作定制（含 AI 辅助绘制），不直接嵌入影视剧照或现成游戏素材。</p>' +
          '<p>六条支线中，《西游记》《水浒传》《红楼梦》取公版原著人物与情节；' +
          '「未来漫游者小灵」为原创转译，不使用原作角色名与具体情节；' +
          '「灵兽会馆」篇中，无涯、风栖、汤圆、灵囊为原创设定；罗小黑按用户提供的参考风格重绘。</p>' +
          '<p class="hint">音效由 WebAudio 实时合成；诗境音乐来自用户提供的曲目，公开发布前请确认使用授权。</p>',
        actions: [{ text: '知道了', kind: 'primary' }]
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
      st.who = st.who === 'dufu' ? 'libai' : 'dufu';
      Book.render(0);
      Book.updateStatus();
      U.toast('视角：' + (st.who === 'dufu' ? '杜甫' : '李白'));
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
    applySettings();
    Data.load().then(function () {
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
