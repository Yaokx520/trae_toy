/* state.js — 进度、存档、数值与收集 */
(function (global) {
  'use strict';

  function storageKey() {
    return (global.Data && Data.campaign && Data.campaign.storageKey) || 'sushi.v1';
  }
  var S = {};

  /* 宏观三项：体魄 / 财力 / 诗名 */
  var DEFAULT_STATS = { ti: 30, qian: 40, shiming: 0 };
  var STAT_MAX = { ti: 120, qian: 240, shiming: 120 };
  /* 旧六项归并：民心、见闻入诗名，豪气入体魄 */
  var STAT_ALIAS = { qian: 'qian', ti: 'ti', shiming: 'shiming', minxin: 'shiming', jianwen: 'shiming', haoqi: 'ti' };

  S.newState = function () {
    var campaign = global.Data && Data.campaign;
    var startChapter = campaign ? campaign.startChapter : 'v1c1';
    var chapter = campaign && Data.chapter(startChapter);
    var firstPage = chapter && chapter.pages && chapter.pages[0];
    var protagonists = (campaign && campaign.protagonists) || ['sushi'];
    var favor = {};
    protagonists.forEach(function (id) { favor[id] = 0; });
    return {
      version: 1,
      campaign: campaign ? campaign.id : 'sushi',
      chapterId: startChapter,
      pageId: firstPage ? firstPage.id : startChapter + 'p1',
      who: (campaign && campaign.startWho) || protagonists[0],
      stats: JSON.parse(JSON.stringify(DEFAULT_STATS)),
      favor: favor,
      flags: {},
      poems: [],
      people: [],
      places: [],
      fenghua: [],
      realms: [],
      souls: [],
      items: [],
      foods: [],
      foodLog: [],
      endings: [],
      sidequests: {},
      dungeons: {},
      history: [],
      branchLog: [],
      visited: []
    };
  };

  var current = null;

  S.get = function () {
    if (!current) current = S.newState();
    return current;
  };
  S.set = function (st) { current = st; };

  function readRaw(slot) {
    try {
      var raw = localStorage.getItem(storageKey() + '.slot' + slot);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  S.hasSlot = function (slot) {
    var d = readRaw(slot);
    return !!(d && d.state);
  };

  S.slotInfo = function (slot) {
    var d = readRaw(slot);
    if (!d || !d.state) return null;
    var st = d.state;
    var ch = Data.chapter(st.chapterId);
    var pl = Data.place(ch && ch.place);
    return {
      slot: slot,
      time: d.time || 0,
      chapter: ch ? ch.title : st.chapterId,
      volume: ch ? (ch.volume + ' · ' + ch.volumeTitle) : '',
      place: pl ? (pl.hist || pl.name) : '',
      page: st.pageId
    };
  };

  S.save = function (slot) {
    try {
      localStorage.setItem(storageKey() + '.slot' + slot, JSON.stringify({ time: Date.now(), state: S.get() }));
      S.setSettings({ lastSlot: slot });
      return true;
    } catch (e) {
      U.toast('存档失败：浏览器存储不可用', 'err');
      return false;
    }
  };

  S.load = function (slot) {
    var d = readRaw(slot);
    if (!d || !d.state) return false;
    current = migrateStats(d.state);
    S.setSettings({ lastSlot: slot });
    return true;
  };

  S.clearSlot = function (slot) {
    localStorage.removeItem(storageKey() + '.slot' + slot);
  };

  S.lastSlot = function () {
    var s = S.settings();
    return typeof s.lastSlot === 'number' ? s.lastSlot : 0;
  };

  /* ── 设置 ── */
  S.settings = function () {
    try {
      var raw = localStorage.getItem(storageKey() + '.settings');
      return raw ? JSON.parse(raw) : { audio: true, ambient: false, theme: 'day', lastSlot: 0, mapFoodLayer: false };
    } catch (e) { return { audio: true, ambient: false, theme: 'day', lastSlot: 0 }; }
  };
  S.setSettings = function (patch) {
    var s = S.settings();
    Object.keys(patch).forEach(function (k) { s[k] = patch[k]; });
    try { localStorage.setItem(storageKey() + '.settings', JSON.stringify(s)); } catch (e) {}
    return s;
  };

  /* ── 数值 ── */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* 旧存档迁移到三项 */
  function migrateStats(st) {
    if (!st.stats) st.stats = JSON.parse(JSON.stringify(DEFAULT_STATS));
    var s = st.stats;
    if (typeof s.minxin === 'number' || typeof s.haoqi === 'number' || typeof s.jianwen === 'number') {
      s.shiming = (s.shiming || 0) + (s.minxin || 0) + (s.jianwen || 0);
      s.ti = (s.ti || 0) + (s.haoqi || 0);
      delete s.minxin; delete s.haoqi; delete s.jianwen;
    }
    s.ti = clamp(typeof s.ti === 'number' ? s.ti : DEFAULT_STATS.ti, 0, STAT_MAX.ti);
    s.qian = clamp(typeof s.qian === 'number' ? s.qian : DEFAULT_STATS.qian, 0, STAT_MAX.qian);
    s.shiming = clamp(typeof s.shiming === 'number' ? s.shiming : DEFAULT_STATS.shiming, 0, STAT_MAX.shiming);
    return st;
  }
  S.migrateStats = migrateStats;

  S.apply = function (effect) {
    if (!effect) return [];
    var st = S.get();
    var notes = [], delta = {};
    Object.keys(STAT_ALIAS).forEach(function (k) {
      if (typeof effect[k] !== 'number' || effect[k] === 0) return;
      var key = STAT_ALIAS[k];
      delta[key] = (delta[key] || 0) + effect[k];
    });
    Object.keys(delta).forEach(function (key) {
      var before = st.stats[key] || 0;
      st.stats[key] = clamp(before + delta[key], 0, STAT_MAX[key]);
      var diff = st.stats[key] - before;
      if (diff !== 0) notes.push(labelOf(key) + (diff > 0 ? ' +' : ' ') + diff);
    });
    if (effect.favor) {
      Object.keys(effect.favor).forEach(function (who) {
        st.favor[who] = (st.favor[who] || 0) + effect.favor[who];
        notes.push(Data.personName(who) + '好感 ' + (effect.favor[who] > 0 ? '+' : '') + effect.favor[who]);
      });
    }
    if (effect.flags) effect.flags.forEach(function (f) { st.flags[f] = true; });
    if (effect.unsetFlags) effect.unsetFlags.forEach(function (f) { delete st.flags[f]; });
    if (effect.collect) {
      Object.keys(effect.collect).forEach(function (kind) {
        (effect.collect[kind] || []).forEach(function (id) { S.collect(kind, id); });
      });
    }
    if (effect.items) effect.items.forEach(function (it) { if (st.items.indexOf(it) < 0) st.items.push(it); });
    if (effect.food) S.foodEvent(effect.food.id, effect.food.action || 'seen', effect.food);
    return notes;
  };

  function labelOf(k) {
    return { qian: '财力', ti: '体魄', shiming: '诗名', minxin: '诗名', haoqi: '体魄', jianwen: '诗名' }[k] || k;
  }
  S.labelOf = labelOf;

  S.collect = function (kind, id) {
    var st = S.get();
    var map = { poem: 'poems', person: 'people', place: 'places', fenghua: 'fenghua', realm: 'realms', soul: 'souls', item: 'items', food: 'foods' };
    var key = map[kind];
    if (!key) return false;
    if (st[key].indexOf(id) >= 0) return false;
    st[key].push(id);
    /* 物品首次入囊即生效数值加成 */
    if (kind === 'item') {
      var item = Data.item(id);
      if (item && item.stats) S.apply(item.stats);
    }
    /* 食货条目首次录入：发放一次性录入奖励 */
    if (kind === 'food') {
      var food = Data.food(id);
      if (food && food.reward) {
        if (food.reward.stats) S.apply(food.reward.stats);
        if (food.reward.item) S.collect('item', food.reward.item);
        if (food.reward.poem) S.collect('poem', food.reward.poem);
      }
      S.logFood(id, 'seen', {});
    }
    return true;
  };

  S.has = function (kind, id) {
    var map = { poem: 'poems', person: 'people', place: 'places', fenghua: 'fenghua', realm: 'realms', soul: 'souls', item: 'items', ending: 'endings', food: 'foods' };
    var key = map[kind];
    return key ? S.get()[key].indexOf(id) >= 0 : false;
  };

  /* 食货事件：seen / bought / cooked / tasted / shared。
     首次录入发条目奖励；同一 action 不重复写日志、不重复发奖。 */
  S.logFood = function (foodId, action, ctx) {
    var st = S.get();
    st.foodLog = st.foodLog || [];
    var exists = st.foodLog.some(function (l) { return l.foodId === foodId && l.action === action; });
    if (exists) return false;
    st.foodLog.push({
      foodId: foodId, action: action,
      chapterId: (ctx && ctx.chapterId) || st.chapterId,
      pageId: (ctx && ctx.pageId) || st.pageId,
      choice: (ctx && ctx.choice) || '',
      at: Date.now()
    });
    if (st.foodLog.length > 300) st.foodLog.shift();
    return true;
  };

  S.foodEvent = function (foodId, action, ctx) {
    var isNew = !S.has('food', foodId);
    if (isNew) S.collect('food', foodId);
    var logged = S.logFood(foodId, action, ctx || {});
    var food = Data.food(foodId);
    var notes = [];
    /* 烹制/食用/分食事件的小额奖励只在该食物首次发生该类事件时给一次，避免重复刷属性 */
    if (logged && food && food.eventRewards && food.eventRewards[action]) {
      notes = S.apply(food.eventRewards[action]);
    }
    return { isNew: isNew, logged: logged, notes: notes };
  };

  /* 食货收集率：独立于诗文收集率，不混入 collectRate，以免旧结局比例失真 */
  S.foodRate = function () {
    var total = (Data.foods || []).length || 1;
    return Math.min(1, S.get().foods.length / total);
  };

  /* 收集率：诗章 / 诗境 / 诗魂 三类加权 */
  S.collectRate = function () {
    var st = S.get();
    var total = (Data.poems.length || 1) + (Data.realms.length || 1) + (Data.souls.length || 1);
    var got = st.poems.length + st.realms.length + Math.min(st.souls.length, Data.souls.length || 0);
    return Math.min(1, got / total);
  };

  /* ── 行进 ── */
  S.travel = function (pageId) {
    var rec = Data.page(pageId);
    if (!rec) return false;
    var st = S.get();
    st.chapterId = rec.chapter.id;
    st.pageId = pageId;
    if (st.visited.indexOf(pageId) < 0) st.visited.push(pageId);
    st.history.push({ chapter: rec.chapter.id, page: pageId, at: Date.now() });
    if (st.history.length > 400) st.history.shift();
    if (rec.chapter.place) {
      S.collect('place', rec.chapter.place);
      var pl = Data.place(rec.chapter.place);
      if (pl && pl.figures) {
        pl.figures.forEach(function (name) {
          var person = Data.people.filter(function (x) { return x.name === name; })[0];
          if (person) S.collect('person', person.id);
        });
      }
      Data.encounterPeople('place', rec.chapter.place);
    }
    return true;
  };

  S.logBranch = function (branchId, text) {
    S.get().branchLog.push({ id: branchId, text: text, at: Date.now() });
    if (S.get().branchLog.length > 200) S.get().branchLog.shift();
  };

  /* ── 支线 / 副本 ── */
  S.sq = function (id) {
    var st = S.get();
    if (!st.sidequests[id]) st.sidequests[id] = { step: 0, done: false, picks: [] };
    return st.sidequests[id];
  };
  S.dungeonState = function (id) {
    var st = S.get();
    if (!st.dungeons[id]) st.dungeons[id] = { done: false, page: 0 };
    return st.dungeons[id];
  };

  /* ── 结局判定 ── */
  function meets(cond, st) {
    if (!cond) return false;
    var s = st.stats || {}, need = {};
    ['ti', 'qian', 'shiming'].forEach(function (k) {
      if (typeof cond[k] === 'number') need[k] = cond[k];
    });
    if (typeof cond.minxin === 'number') need.shiming = Math.max(need.shiming || 0, cond.minxin);
    if (typeof cond.jianwen === 'number') need.shiming = Math.max(need.shiming || 0, cond.jianwen);
    if (typeof cond.haoqi === 'number') need.ti = Math.max(need.ti || 0, cond.haoqi);
    if (need.shiming && (s.shiming || 0) < need.shiming) return false;
    if (need.ti && (s.ti || 0) < need.ti) return false;
    if (need.qian && (s.qian || 0) < need.qian) return false;
    if (typeof cond.collect === 'number' && S.collectRate() < cond.collect) return false;
    if (cond.flags && cond.flags.length) {
      for (var i = 0; i < cond.flags.length; i++) if (!st.flags[cond.flags[i]]) return false;
    }
    if (cond.anyFlags && cond.anyFlags.length) {
      var hit = cond.anyFlags.some(function (f) { return st.flags[f]; });
      if (!hit) return false;
    }
    if (typeof cond.favor === 'number') {
      var protagonists = Data.protagonists();
      var totalFavor = protagonists.reduce(function (sum, id) { return sum + (st.favor[id] || 0); }, 0);
      if (totalFavor / protagonists.length < cond.favor) return false;
    }
    if (typeof cond.dungeons === 'number') {
      var dn = Object.keys(st.dungeons).filter(function (k) { return st.dungeons[k].done; }).length;
      if (dn < cond.dungeons) return false;
    }
    if (typeof cond.realms === 'number' && st.realms.length < cond.realms) return false;
    if (typeof cond.foods === 'number' && (st.foods || []).length < cond.foods) return false;
    return true;
  }
  S.meets = meets;

  S.endingStatus = function () {
    var st = S.get();
    return Data.endings.map(function (e) {
      var ok = meets(e.cond, st);
      var done = st.endings.indexOf(e.id) >= 0;
      return { ending: e, condMet: ok, unlocked: done };
    });
  };

  S.unlockEnding = function (id) {
    var st = S.get();
    if (st.endings.indexOf(id) < 0) { st.endings.push(id); return true; }
    return false;
  };

  /* 终章结算：结局顺序由当前篇 manifest 决定 */
  S.resolveEnding = function () {
    var order = (Data.campaign && Data.campaign.endingOrder) || Data.endings.map(function (e) { return e.id; });
    var st = S.get();
    for (var i = 0; i < order.length; i++) {
      var e = Data.ending(order[i]);
      if (e && meets(e.cond, st)) return e;
    }
    return Data.endings[Data.endings.length - 1] || null;
  };

  S.snapshot = function () {
    return JSON.parse(JSON.stringify(S.get()));
  };
  S.restore = function (snap) {
    current = JSON.parse(JSON.stringify(snap));
  };

  global.State = S;
})(window);
