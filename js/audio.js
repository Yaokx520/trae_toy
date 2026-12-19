/* audio.js — WebAudio 合成音：古琴拨弦、风铃、纸页、入景 */
(function (global) {
  'use strict';

  var ctx = null;
  var enabled = true;
  var ambientOn = false;
  var ambientTimer = null;

  function ensure() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch (e) {
      return null;
    }
    return ctx;
  }

  /* 五声音阶：宫商角徵羽 */
  var PENTA = [196.00, 220.00, 246.94, 293.66, 329.63, 392.00, 440.00, 493.88, 587.33, 659.25];

  function note(freq, when, dur, gain, type) {
    var c = ensure();
    if (!c) return;
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g).connect(c.destination);
    o.start(when);
    o.stop(when + dur + 0.05);
  }

  function noise(when, dur, gain, freq, q) {
    var c = ensure();
    if (!c) return;
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq || 1200;
    bp.Q.value = q || 0.8;
    var g = c.createGain();
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(bp).connect(g).connect(c.destination);
    src.start(when);
  }

  /* 诗境曲库：按情绪分类，具体用哪首由数据的 music 字段决定 */
  var MUSIC_TRACKS = {
    cangshang: { title: '参商', src: 'assets/music/参商.mp3' },
    huajianci: { title: '花间辞', src: 'assets/music/花间辞.mp3' },
    hudie: { title: '蝴蝶停在指挥棒上', src: 'assets/music/蝴蝶停在指挥棒上.mp3' },
    jianxiao: { title: '剑啸江湖', src: 'assets/music/剑啸江湖.mp3' },
    tiandi: { title: '天地缓缓', src: 'assets/music/天地缓缓.mp3' },
    wanxiang: { title: '万象长安', src: 'assets/music/万象长安.mp3' },
    taohua: { title: '桃花树下桃花仙', src: 'assets/music/桃花树下桃花仙.mp3' },
    shanhai: { title: '山海相逢', src: 'assets/music/山海相逢.mp3' },
    xingcha: { title: '星茶会', src: 'assets/music/星茶会.mp3' },
    ruji: { title: '如寄', src: 'assets/music/如寄.mp3' },
    yihuayijian: { title: '一花一剑', src: 'assets/music/一花一剑.mp3' },
    renjian: { title: '人间惊鸿宴', src: 'assets/music/人间惊鸿宴.mp3' },
    zaomeng: { title: '载梦行舟', src: 'assets/music/载梦行舟.mp3' },
    chuntingxue: { title: '春庭雪', src: 'assets/music/春庭雪.mp3' },
    meijianxue: { title: '眉间雪', src: 'assets/music/眉间雪.mp3' },
    jiangshanxue: { title: '江山雪', src: 'assets/music/江山雪.mp3' },
    rongyao: { title: '荣耀向我俯首', src: 'assets/music/荣耀向我俯首.mp3' },
    intro_yuexia: { title: '月下三兄贵进行曲', src: 'assets/music/月下三兄贵进行曲.mp3' },
    intro_killer: { title: 'killer吉良吉影', src: 'assets/music/killer吉良吉影.mp3' },
    intro_baitian: { title: '白金之星进行曲', src: 'assets/music/白金之星进行曲.mp3' }
  };
  var MUSIC_VOLUME = 0.42;
  var musicPlayer = null, musicKey = '', musicCue = null, musicActive = false,
    musicMuted = false, musicErrorNotified = false, musicSeq = 0, musicFade = null;

  function trackOf(key) { return MUSIC_TRACKS[key] || MUSIC_TRACKS.ruji; }
  function syncMusicButton() {
    var b = document.getElementById('realmMusicToggle');
    if (!b) return;
    var title = trackOf(musicKey).title;
    b.classList.toggle('muted', musicMuted);
    b.setAttribute('aria-pressed', musicMuted ? 'true' : 'false');
    b.setAttribute('aria-label', (musicMuted ? '取消音乐静音' : '音乐静音') + '，当前曲目：' + title);
    b.title = (musicMuted ? '取消静音' : '静音') + ' · ' + title;
  }
  function notifyMusicError() {
    if (!musicActive || musicErrorNotified) return;
    musicErrorNotified = true;
    U.toast('《' + trackOf(musicKey).title + '》暂时无法播放', 'err');
  }
  function ensureMusic() {
    if (musicPlayer) return musicPlayer;
    musicPlayer = document.createElement('audio');
    musicPlayer.preload = 'none';
    musicPlayer.loop = true;
    musicPlayer.volume = MUSIC_VOLUME;
    musicPlayer.addEventListener('error', notifyMusicError);
    return musicPlayer;
  }
  function fadeTo(volume, ms, done) {
    clearInterval(musicFade);
    if (!musicPlayer) return;
    var player = musicPlayer, from = player.volume;
    var steps = Math.max(1, Math.round(ms / 40)), i = 0;
    musicFade = setInterval(function () {
      i += 1;
      player.volume = Math.max(0, Math.min(1, from + (volume - from) * (i / steps)));
      if (i >= steps) { clearInterval(musicFade); if (done) done(); }
    }, 40);
  }
  function playMusic() {
    if (!musicActive || musicMuted || !musicPlayer) return;
    var result = musicPlayer.play();
    if (result && result.catch) result.catch(function (err) {
      if (err && err.name === 'NotAllowedError') U.toast('点击右上角 🎵 开启诗境音乐');
    });
  }
  /* 切曲：旧曲先淡出，新曲载入后淡入；连点只保留最后一次 */
  function switchMusic(key) {
    var cue = MUSIC_TRACKS[key] ? key : 'ruji';
    var player = ensureMusic();
    var needLoad = player.getAttribute('src') !== trackOf(cue).src;
    var seq = ++musicSeq;
    musicKey = cue;
    musicErrorNotified = false;
    syncMusicButton();
    function start() {
      if (seq !== musicSeq) return;
      if (needLoad) {
        player.src = trackOf(cue).src;
        player.volume = 0.0001;
        player.load();
      }
      playMusic();
      fadeTo(MUSIC_VOLUME, 900);
    }
    if (needLoad && !player.paused) fadeTo(0.0001, 420, start);
    else start();
  }

  /* ── 封面开场曲：三首轮播，独立播放器，不与诗境抢声道 ── */
  var DEFAULT_INTRO_TRACKS = ['intro_yuexia', 'intro_killer', 'intro_baitian'];
  var INTRO_TRACKS = DEFAULT_INTRO_TRACKS.slice();
  var introPlayer = null, introIndex = 0, introActive = false, introGestureBound = false;

  function introTrack() { return MUSIC_TRACKS[INTRO_TRACKS[introIndex]] || MUSIC_TRACKS.intro_yuexia; }
  function ensureIntro() {
    if (introPlayer) return introPlayer;
    introPlayer = document.createElement('audio');
    introPlayer.preload = 'auto';
    introPlayer.hidden = true;
    document.body.appendChild(introPlayer);
    introPlayer.volume = 0.5;
    introPlayer.addEventListener('ended', function () {
      introIndex = (introIndex + 1) % INTRO_TRACKS.length;
      if (!introActive) return;
      introPlayer.src = introTrack().src;
      introPlayer.load();
      playIntro();
    });
    introPlayer.addEventListener('error', function () {
      if (introActive && !musicMuted) U.toast('开场曲暂时无法播放');
    });
    return introPlayer;
  }
  function playIntro() {
    if (!introActive || musicMuted || !introPlayer) return;
    var r = introPlayer.play();
    if (r && r.catch) r.catch(function (err) {
      if (err && err.name === 'NotAllowedError') bindIntroGesture();
    });
  }
  /* 浏览器禁止自动播放时，等用户第一次触碰封面再起 */
  function bindIntroGesture() {
    if (introGestureBound) return;
    introGestureBound = true;
    function once(ev) {
      document.removeEventListener('pointerdown', once);
      document.removeEventListener('keydown', once);
      introGestureBound = false;
      if (!introActive) return;
      var t = ev && ev.target;
      if (t && t.closest && (t.closest('#startBtn') || t.closest('#continueBtn'))) return;
      playIntro();
    }
    document.addEventListener('pointerdown', once);
    document.addEventListener('keydown', once);
  }

  var API = {
    get enabled() { return enabled; },
    setEnabled: function (v) { enabled = !!v; if (!enabled) API.ambient(false); },
    /* cue: { base: 曲目键, cards: { 意象id: 曲目键 } } */
    startMusic: function (cue) {
      musicCue = cue || {};
      musicMuted = State.settings().musicMuted === true;
      musicActive = true;
      switchMusic(musicCue.base);
    },
    selectCardMusic: function (cardId) {
      var map = (musicCue && musicCue.cards) || {};
      if (!map[cardId]) return false;
      musicActive = true;
      switchMusic(map[cardId]);
      return true;
    },
    stopMusic: function () {
      musicActive = false;
      clearInterval(musicFade);
      if (musicPlayer) musicPlayer.pause();
      syncMusicButton();
    },
    toggleMusic: function () {
      musicMuted = !musicMuted;
      State.setSettings({ musicMuted: musicMuted });
      if (musicMuted) {
        clearInterval(musicFade);
        if (musicPlayer) musicPlayer.pause();
        if (introPlayer) introPlayer.pause();
      } else {
        if (introActive) playIntro();
        if (musicActive) {
          if (!musicPlayer || !musicPlayer.getAttribute('src')) switchMusic(musicCue && musicCue.base);
          else { playMusic(); fadeTo(MUSIC_VOLUME, 600); }
        }
      }
      syncMusicButton();
      return musicMuted;
    },
    syncMusicButton: syncMusicButton,
    /* 封面开场曲 */
    startIntro: function () {
      if (introActive) return;
      musicMuted = State.settings().musicMuted === true;
      introActive = true;
      var p = ensureIntro();
      if (!p.getAttribute('src')) { p.src = introTrack().src; p.load(); }
      playIntro();
    },
    stopIntro: function () {
      introActive = false;
      if (introPlayer) introPlayer.pause();
    },
    setIntroTracks: function (keys) {
      var next = (keys && keys.length ? keys : DEFAULT_INTRO_TRACKS).filter(function (k) { return MUSIC_TRACKS[k]; });
      if (!next.length) next = DEFAULT_INTRO_TRACKS.slice();
      INTRO_TRACKS = next;
      introIndex = 0;
      if (introPlayer) {
        introPlayer.pause();
        introPlayer.removeAttribute('src');
      }
    },
    get introTitle() { return introTrack().title; },
    get musicMuted() { return musicMuted; },
    get currentMusicTitle() { return trackOf(musicKey).title; },
    resume: function () { var c = ensure(); if (c && c.state === 'suspended') c.resume(); },
    play: function (kind) {
      if (!enabled) return;
      var c = ensure();
      if (!c) return;
      if (c.state === 'suspended') c.resume();
      var t = c.currentTime + 0.001;
      switch (kind) {
        case 'pluck':
          note(PENTA[Math.floor(Math.random() * PENTA.length)], t, 1.2, 0.07);
          note(PENTA[0] / 2, t, 1.6, 0.05, 'sine');
          break;
        case 'chime':
          note(PENTA[7], t, 2.2, 0.05, 'sine');
          note(PENTA[9], t + 0.06, 2.0, 0.035, 'sine');
          break;
        case 'page':
          noise(t, 0.22, 0.20, 2400, 0.5);
          noise(t + 0.05, 0.14, 0.10, 700, 0.7);
          break;
        case 'enter':
          note(PENTA[3], t, 2.4, 0.06, 'sine');
          note(PENTA[5], t + 0.18, 2.2, 0.045, 'sine');
          note(PENTA[8], t + 0.36, 2.6, 0.03, 'sine');
          break;
        case 'reward':
          note(PENTA[5], t, 0.9, 0.06);
          note(PENTA[7], t + 0.12, 0.9, 0.05);
          note(PENTA[9], t + 0.24, 1.4, 0.04);
          break;
        case 'moon':
          note(PENTA[7], t, 2.8, 0.045, 'sine'); note(PENTA[9], t + 0.22, 3.0, 0.032, 'sine'); note(PENTA[2], t + 0.08, 2.4, 0.028, 'sine'); break;
        case 'wine':
          noise(t, 0.32, 0.09, 620, 0.7); note(PENTA[2], t, 0.65, 0.055); note(PENTA[4], t + 0.13, 0.85, 0.04, 'sine'); break;
        case 'sword':
          noise(t, 0.18, 0.16, 4200, 1.8); note(PENTA[9], t, 0.6, 0.04, 'sine'); note(PENTA[8], t + 0.08, 0.9, 0.025, 'sine'); break;
        case 'snow':
          noise(t, 1.1, 0.045, 3400, 0.5); note(PENTA[9], t, 2.2, 0.035, 'sine'); note(PENTA[7], t + 0.42, 2.4, 0.025, 'sine'); break;
        case 'goose':
          note(PENTA[5], t, 0.6, 0.055, 'sine'); note(PENTA[3], t + 0.22, 0.9, 0.045, 'sine'); break;
        case 'swallow':
          note(PENTA[9], t, 0.18, 0.04, 'sine'); note(PENTA[8], t + 0.12, 0.22, 0.04, 'sine'); note(PENTA[9], t + 0.28, 0.3, 0.03, 'sine'); break;
        case 'boat':
          noise(t, 1.2, 0.065, 460, 0.6); note(PENTA[0] / 2, t, 2.4, 0.05, 'sine'); note(PENTA[3], t + 0.3, 1.5, 0.025, 'sine'); break;
        case 'willow':
          noise(t, 0.9, 0.055, 1650, 0.45); note(PENTA[4], t, 1.2, 0.035, 'sine'); note(PENTA[5], t + 0.18, 1.4, 0.03, 'sine'); break;
        case 'flower':
          note(PENTA[5], t, 1.0, 0.045); note(PENTA[7], t + 0.13, 1.4, 0.04, 'sine'); note(PENTA[8], t + 0.28, 1.7, 0.03, 'sine'); break;
        case 'ink':
          noise(t, 0.18, 0.10, 900, 0.6); note(PENTA[0] / 2, t, 1.5, 0.055, 'sine'); note(PENTA[2], t + 0.16, 1.1, 0.03); break;
        case 'fail':
          note(PENTA[1], t, 1.0, 0.05, 'sine');
          break;
        case 'click':
          note(PENTA[4], t, 0.12, 0.035, 'sine');
          break;
      }
    },
    ambient: function (on) {
      if (on === undefined) on = !ambientOn;
      ambientOn = !!on;
      clearInterval(ambientTimer);
      if (!ambientOn || !enabled) return;
      var tick = function () {
        if (!ambientOn) return;
        var c = ensure();
        if (!c) return;
        var t = c.currentTime + 0.02;
        note(PENTA[Math.floor(Math.random() * 3)], t, 3.2, 0.018, 'sine');
      };
      tick();
      ambientTimer = setInterval(tick, 6200);
    },
    get ambientOn() { return ambientOn; }
  };

  global.Audio = API;
})(window);
