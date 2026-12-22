/* data.js — 按篇读取 manifest，载入并索引当前篇 JSON 数据 */
(function (global) {
  'use strict';

  var D = {
    campaign: null,
    chapters: [],
    chapterOrder: [],
    chapterById: {},
    pageIndex: {},
    branches: [],
    branchById: {},
    endings: [],
    poems: [],
    places: [],
    regions: [],
    regionById: {},
    names: [],
    geo: {},
    people: [],
    portraits: {},
    fenghua: [],
    souls: [],
    anecdotes: [],
    sidequests: [],
    items: [],
    dungeons: [],
    realms: [],
    dialogues: [],
    foods: []
  };

  var idx = {
    poem: {}, place: {}, person: {}, arena: {}, sidequest: {}, item: {}, dungeon: {}, realm: {}, ending: {}, fenghua: {}, soul: {}, food: {}
  };

  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' 载入失败（' + r.status + '）');
      return r.json();
    });
  }

  D.load = function (campaignId) {
    var id = campaignId || 'sushi';
    return getJSON('data/campaigns/' + id + '/manifest.json').then(function (manifest) {
      D.campaign = manifest;
      var volumes = manifest.volumes || [];
      var files = manifest.files || {};
      var keys = volumes.concat(Object.keys(files).filter(function (k) {
        return volumes.indexOf(k) < 0;
      }));
      return Promise.all(keys.map(function (k) {
        return getJSON(files[k]).then(function (json) { return { k: k, json: json }; });
      })).then(function (list) {
        var raw = {};
        list.forEach(function (item) { raw[item.k] = item.json; });

        volumes.forEach(function (v) {
          var volDoc = raw[v] || {};
          ((volDoc.chapters) || []).forEach(function (ch) {
            /* 章节级缺 volume/volumeTitle 时，从卷文件级字段回退补全 */
            if (!ch.volume) ch.volume = volDoc.volume || ('卷' + ({ v1: '一', v2: '二', v3: '三', v4: '四' }[v] || v));
            if (!ch.volumeTitle) ch.volumeTitle = volDoc.volumeTitle || volDoc.volTitle || '';
            D.chapters.push(ch);
            D.chapterOrder.push(ch.id);
            D.chapterById[ch.id] = ch;
            (ch.pages || []).forEach(function (pg, i) {
              D.pageIndex[pg.id] = { chapter: ch, page: pg, index: i };
            });
          });
        });

        D.branches = (raw.branches || {}).branches || [];
        D.branches.forEach(function (b) { D.branchById[b.id] = b; });

        D.endings = (raw.endings || {}).endings || [];
        D.endings.forEach(function (e) { idx.ending[e.id] = e; });

        D.poems = (raw.poems || {}).poems || [];
        D.poems.forEach(function (p) { idx.poem[p.id] = p; });

        D.places = (raw.places || {}).places || [];
        D.places.forEach(function (p) { idx.place[p.id] = p; });

        /* 路级行政区划（regions），用于地图路 pin 与路级概览 */
        D.regions = (raw.regions || {}).regions || [];
        D.regions.forEach(function (r) { D.regionById[r.id] = r; });

        /* 地名册：优先使用 manifest.files.names 显式数据；缺省时由 places 派生，
           字段统一为 hist（历史地名）/modern（今名），不再存在 tang 兼容别名。 */
        D.names = (raw.names || {}).names || [];
        if (!D.names.length && D.places.length) {
          var seenHist = {};
          D.places.forEach(function (p) {
            var shortHist = String(p.hist || '').replace(/[（(].*$/, '').trim();
            if (!shortHist || !p.modern || seenHist[shortHist]) return;
            seenHist[shortHist] = true;
            D.names.push({
              hist: shortHist,
              modern: p.modern,
              note: [p.lu, p.zhou, p.jun].filter(Boolean).join(' · ') || '',
              placeId: p.id
            });
          });
        }
        D.geo = raw.geo || {};

        D.people = (raw.people || {}).people || [];
        D.people.forEach(function (p) { idx.person[p.id] = p; });

        D.portraits = (raw.portraits && raw.portraits.characters) || {};
        D.portraitChapters = (raw.portraits && raw.portraits.chapters) || {};

        D.fenghua = (raw.fenghua || {}).cards || [];
        D.fenghua.forEach(function (c) { idx.fenghua[c.id] = c; });

        D.souls = (raw.souls && raw.souls.souls) || [];
        D.souls.forEach(function (s) { idx.soul[s.name] = s; });

        D.anecdotes = (raw.anecdotes || {}).anecdotes || [];

        D.sidequests = (raw.sidequests || {}).sidequests || [];
        D.sidequests.forEach(function (s) { idx.sidequest[s.id] = s; });
        D.items = (raw.sidequests || {}).items || [];
        D.items.forEach(function (item) {
          idx.item[item.name] = item;
          (item.aliases || []).forEach(function (alias) { idx.item[alias] = item; });
        });

        D.dungeons = (raw.dungeons || {}).dungeons || [];
        D.dungeons.forEach(function (d) { idx.dungeon[d.id] = d; });

        D.realms = (raw.realms || {}).realms || [];
        D.realms.forEach(function (r) { idx.realm[r.id] = r; });

        D.dialogues = (raw.dialogues && raw.dialogues.dialogues) || [];

        D.foods = (raw.foods && raw.foods.foods) || [];
        D.foods.forEach(function (f) { idx.food[f.id] = f; });

        return D;
      });
    });
  };

  D.chapter = function (id) { return D.chapterById[id] || null; };
  D.page = function (id) { return D.pageIndex[id] || null; };
  D.place = function (id) { return idx.place[id] || null; };
  D.poem = function (id) { return idx.poem[id] || null; };
  /* 路级行政区划方法 */
  D.region = function (id) { return D.regionById[id] || null; };
  D.placesOfRegion = function (regionId) {
    var r = D.region(regionId); if (!r) return [];
    return (r.places || []).map(function (pid) { return D.place(pid); }).filter(Boolean);
  };
  D.foodsOfRegion = function (regionId) {
    var r = D.region(regionId); if (!r) return [];
    return (r.foods || []).map(function (fid) { return D.food(fid); }).filter(Boolean);
  };
  D.regionOfPlace = function (placeId) {
    var p = D.place(placeId); if (!p) return null;
    var rid = p.region;
    if (rid) return D.region(rid);
    /* fallback：遍历 regions.find */
    return D.regions.filter(function (r) {
      return (r.places || []).indexOf(placeId) >= 0;
    })[0] || null;
  };
  D.person = function (id) { return idx.person[id] || null; };
  D.protagonists = function () {
    return (D.campaign && D.campaign.protagonists) || ['sushi'];
  };
  D.personName = function (id) {
    var p = D.person(id);
    return p ? p.name : id;
  };
  D.startChapter = function () {
    return (D.campaign && D.campaign.startChapter) || 'v1c1';
  };
  D.startWho = function () {
    return (D.campaign && D.campaign.startWho) || D.protagonists()[0];
  };
  /* 本章主角：决定左侧立绘人物 */
  D.chapterProtagonist = function (chapterId) {
    var rule = D.portraitChapters[chapterId] || {};
    return D.protagonists().indexOf(rule.protagonist) >= 0 ? rule.protagonist : D.startWho();
  };
  D.portraitForChapter = function (chapterId, who) {
    var rule = D.portraitChapters[chapterId];
    if (!rule) return null;
    var protagonist = D.chapterProtagonist(chapterId);
    var personId = rule[who] ? who : (rule[protagonist] ? protagonist : D.startWho());
    if (!rule[personId]) return null;
    var character = D.portraits[personId];
    if (!character) return null;
    var variantId = rule[personId] || character.default;
    var variant = character.variants.filter(function (v) { return v.id === variantId; })[0];
    return variant ? { personId: personId, character: character, variant: variant } : null;
  };
  D.encounterPeople = function (kind, id) {
    Object.keys(D.portraits).forEach(function (personId) {
      var encounter = D.portraits[personId].encounter;
      if (encounter && encounter[kind] === id) global.State.collect('person', personId);
    });
    D.people.forEach(function (p) {
      var encounter = p.encounter;
      if (encounter && encounter[kind] === id) global.State.collect('person', p.id);
    });
  };
  D.portraitStatus = function (personId, variant) {
    if (!global.State.has('person', personId)) return { unlocked: false, reason: '尚未相识' };
    if (variant.place && !global.State.has('place', variant.place)) {
      var place = D.place(variant.place);
      return { unlocked: false, reason: '到访' + (place ? (place.hist || place.name) : '对应地点') + '后解锁' };
    }
    if (variant.realm && !global.State.has('realm', variant.realm)) {
      return { unlocked: false, reason: '完成对应诗境后解锁' };
    }
    return { unlocked: true, reason: '' };
  };
  D.item = function (name) { return idx.item[name] || null; };
  D.realm = function (id) { return idx.realm[id] || null; };
  D.sidequest = function (id) { return idx.sidequest[id] || null; };
  D.dungeon = function (id) { return idx.dungeon[id] || null; };
  D.ending = function (id) { return idx.ending[id] || null; };
  D.fenghuaCard = function (id) { return idx.fenghua[id] || null; };
  D.soul = function (name) { return idx.soul[name] || null; };
  D.food = function (id) { return idx.food[id] || null; };
  D.foodsOfPlace = function (placeId) {
    return D.foods.filter(function (f) { return f.place === placeId; });
  };
  D.branch = function (id) { return D.branchById[id] || null; };
  D.branchesOfPage = function (pageId) {
    return D.branches.filter(function (b) { return b.page === pageId; });
  };
  D.realmsOfPlace = function (placeId) {
    return D.realms.filter(function (r) { return r.place === placeId; });
  };
  D.sidequestsOfPlace = function (placeId, chapterId) {
    return D.sidequests.filter(function (s) {
      return s.trigger === placeId && (!chapterId || !s.chapter || s.chapter === chapterId);
    });
  };
  D.chapterIndex = function (id) { return D.chapterOrder.indexOf(id); };
  D.nextChapter = function (id) {
    var i = D.chapterIndex(id);
    return i >= 0 && i + 1 < D.chapterOrder.length ? D.chapter(D.chapterOrder[i + 1]) : null;
  };
  D.totalCounts = function () {
    return {
      poems: D.poems.length,
      places: D.places.length,
      people: D.people.length,
      fenghua: D.fenghua.length,
      souls: D.souls.length,
      realms: D.realms.length,
      endings: D.endings.length,
      sidequests: D.sidequests.length,
      dungeons: D.dungeons.length,
      foods: D.foods.length,
      names: D.names.length
    };
  };

  global.Data = D;
})(window);
