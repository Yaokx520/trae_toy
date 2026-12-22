/* tools.js — 行囊 / 诗囊 / 图鉴 / 结局 / 书签 / 设置 / 支线与副本 */
(function (global) {
  'use strict';

  var T = {};

  function statRow() {
    var s = State.get().stats;
    var tiers = (global.Book && global.Book.statTiers) ? global.Book.statTiers(s) : {};
    return '' +
      '<div class="progress-row" style="justify-content:space-between">' +
      '<span>体魄 <b>' + U.esc(tiers.ti || '') + '</b></span>' +
      '<span>财力 <b>' + U.esc(tiers.qian || '') + '</b></span>' +
      '<span>诗名 <b>' + U.esc(tiers.shiming || '') + '</b></span>' +
      '</div>';
  }

  function itemIcon(item) {
    item = item || {};
    if (item.image) return '<img class="item-photo" src="' + U.esc(item.image) + '" alt="' + U.esc(item.name || '行囊物品') + '" loading="lazy">';
    return '<svg class="item-svg" viewBox="0 0 64 64" aria-hidden="true"><use href="assets/ui/item-icons.svg?v=2#' + U.esc(item.icon || 'keepsake') + '"></use></svg>';
  }

  function openItem(name) {
    var item = Data.item(name) || {
      name: name, icon: 'keepsake', color: '#9c3b30', source: '旅途中拾得',
      use: '纪念收藏，无数值加成。', description: '一件被行囊收好的旧物，静静留着一段旅途的痕迹。'
    };
    var actions = [];
    if (item.sidequest) actions.push({ text: '重温出处', kind: 'ghost', onClick: function () { T.openSidequest(item.sidequest); } });
    actions.push({ text: '收好', kind: 'primary' });
    Audio.play('pluck');
    U.modal({
      title: '物品 · ' + item.name,
      body: '<div class="item-detail" style="--item-color:' + U.esc(item.color || '#9c3b30') + '">' +
        '<div class="item-hero">' + itemIcon(item) + '<span class="item-hero-seal">物</span></div>' +
        '<p class="item-description">' + U.esc(item.description) + '</p>' +
        '<dl class="item-facts"><dt>来源</dt><dd>' + U.esc(item.source) + '</dd>' +
        '<dt>用途</dt><dd>' + U.esc(item.use) + '</dd></dl></div>',
      actions: actions
    });
  }

  /* 诗魂 · 景点渲染 */
  function openSoul(name) {
    var soul = Data.soul(name);
    if (!soul) return;
    var place = Data.place(soul.place) || {};
    var scenes = [{ scene: soul.scene, verse: soul.verse, art: soul.art, text: soul.text }].concat(soul.extra || []);
    var tabs = scenes.length > 1 ? '<div class="tabs soul-tabs">' + scenes.map(function (s, i) {
      return '<button type="button" class="' + (i === 0 ? 'active' : '') + '" data-scene="' + i + '">' + U.esc(s.scene) + '</button>';
    }).join('') + '</div>' : '';
    var api = U.modal({
      title: '诗魂 · ' + soul.name,
      body: '<div class="soul-view">' +
        '<div class="soul-hero"><img class="soul-image" src="' + U.esc(scenes[0].art) + '" alt="' + U.esc(scenes[0].scene) + '"></div>' +
        '<div class="soul-caption"><b class="soul-scene">' + U.esc(scenes[0].scene) + '</b>' +
        '<span>' + U.esc((place.hist || '') + (place.modern ? ' · 今 ' + place.modern : '')) + '</span></div>' +
        '<p class="soul-verse">' + U.esc(scenes[0].verse) + '</p>' +
        '<p class="soul-text">' + U.esc(scenes[0].text) + '</p>' + tabs + '</div>',
      actions: [{ text: '收好', kind: 'primary' }]
    });
    U.$$('[data-scene]', api.body).forEach(function (b) {
      b.addEventListener('click', function () {
        var s = scenes[+b.dataset.scene];
        if (!s) return;
        var img = U.$('.soul-image', api.body);
        if (img) {
          img.style.opacity = 0;
          setTimeout(function () { img.src = s.art; img.alt = s.scene; img.style.opacity = 1; }, 140);
        }
        var scene = U.$('.soul-scene', api.body); if (scene) scene.textContent = s.scene;
        var verse = U.$('.soul-verse', api.body); if (verse) verse.textContent = s.verse;
        var text = U.$('.soul-text', api.body); if (text) text.textContent = s.text;
        U.$$('[data-scene]', api.body).forEach(function (x) { x.classList.toggle('active', x === b); });
        Audio.play('click');
      });
    });
  }

  /* ── 行囊 ── */
  T.bag = function () {
    var st = State.get();
    var rate = Math.round(State.collectRate() * 100);
    var body = '' +
      '<div class="entry"><h4>体魄与行装</h4>' + statRow() + '</div>' +
      '<div class="entry"><h4>收集进度 <small>' + rate + '%</small></h4>' +
      '<div class="progress-bar"><i style="width:' + rate + '%"></i></div>' +
          '<span>诗章 ' + st.poems.length + '/' + Data.poems.length +
      '　诗境 ' + st.realms.length + '/' + Data.realms.length +
      '　诗魂 ' + st.souls.length + '/' + Data.souls.length +
      '　食货 ' + (st.foods || []).length + '/' + Data.foods.length +
      '　地名 ' + st.places.length + '/' + Data.places.length + '</p></div>' +
      '<div class="entry"><h4>诗魂 <small>点击可览其景</small></h4>' +
      '<div class="soul-grid">' + Data.souls.map(function (s) {
        var got = st.souls.indexOf(s.name) >= 0;
        var pl = Data.place(s.place) || {};
        return '<button type="button" class="soul-item' + (got ? '' : ' locked') + '" data-soul="' + U.esc(s.name) + '"' +
          (got ? '' : ' disabled') + '>' +
          '<span class="soul-art">' + (got ? '<img src="' + U.esc(s.art) + '" alt="' + U.esc(s.scene) + '" loading="lazy">' : '') + '</span>' +
          '<span class="soul-info"><b>' + U.esc(got ? s.name : '未得') + '</b>' +
          '<span>' + U.esc(got ? s.scene + ' · ' + (pl.hist || '') : '诗魂未聚') + '</span></span></button>';
      }).join('') + '</div></div>' +
      '<div class="entry"><h4>物件 <small>点击查看来源与用途</small></h4>' +
      (st.items.length ? '<div class="inventory-grid">' + st.items.map(function (name) {
        var item = Data.item(name) || {};
        var bonus = item.stats ? Object.keys(item.stats).map(function (k) {
          return ({ ti: '体', qian: '财', shiming: '名' })[k] + '+' + item.stats[k];
        }).join(' ') : '';
        return '<button type="button" class="inventory-item" data-item="' + U.esc(name) + '" style="--item-color:' + U.esc(item.color || '#9c3b30') + '"' +
          ' title="' + U.esc('来源：' + (item.source || '旅途中拾得') + '\n用途：' + (item.use || '纪念收藏')) + '">' +
          '<span class="inventory-icon">' + itemIcon(item) + '</span><span class="inventory-name">' + U.esc(name) + '</span>' +
          (bonus ? '<span class="inventory-bonus">' + U.esc(bonus) + '</span>' : '') + '</button>';
      }).join('') + '</div>' : '<p class="meta">囊中空空，只有半块胡饼。</p>') + '</div>' +
      '<div class="entry"><h4>支线 <small>' + Data.sidequests.length + ' 条</small></h4>' +
      Data.sidequests.map(function (s) {
        var q = st.sidequests[s.id];
        var stars = q ? (q.done ? 3 : Math.min(3, q.step)) : 0;
        var lack = gateLack(s);
        return '<div class="row"><div class="r-main"><b>' + U.esc(s.name) + '</b>' +
          '<span>' + (q ? (q.done ? '已完成 · ' : '进行中 ') + '★'.repeat(stars) + '☆'.repeat(3 - stars) : '未触发 · 在' + U.esc((Data.place(s.trigger) || {}).hist || '')) +
          (s.gate ? ' · 门槛 ' + U.esc(gateLabel(s)) : '') + '</span></div>' +
          '<button class="btn small' + (lack ? ' ghost' : '') + '" data-sq="' + s.id + '">' + (q && q.done ? '回顾' : (lack ? '未够格' : '去看看')) + '</button></div>';
      }).join('') + '</div>';

    U.drawer({
      title: '行囊',
      content: body,
      onMount: function (root) {
        U.$$('[data-item]', root).forEach(function (b) {
          b.addEventListener('click', function () { openItem(b.dataset.item); });
        });
        U.$$('[data-soul]', root).forEach(function (c) {
          c.addEventListener('click', function () { openSoul(c.dataset.soul); });
        });
        U.$$('[data-sq]', root).forEach(function (b) {
          b.addEventListener('click', function () { T.openSidequest(b.dataset.sq); });
        });
      }
    });
  };

  /* ── 诗囊（含体裁筛选：诗 / 词 / 赋 / 文，不把文章标成“诗”） ── */
  T.poems = function () {
    var st = State.get();
    var got = Data.poems.filter(function (p) { return st.poems.indexOf(p.id) >= 0; });
    var TYPES = ['全部', '诗', '词', '赋', '文'];
    var body = '<p class="hint">已得 ' + got.length + ' / ' + Data.poems.length + ' 篇（诗、词、赋、文分列）。点开看原文与考据。</p>' +
      '<div class="seg poem-type-filter" id="poemTypeFilter" style="margin:10px 0">' +
      TYPES.map(function (t, i) {
        return '<button type="button" data-ptype="' + t + '" class="' + (i === 0 ? 'active' : '') + '">' + t + '</button>';
      }).join('') + '</div>' +
      '<div class="card-grid" id="poemGrid" style="margin-top:10px">' +
      Data.poems.map(function (p) {
        var has = st.poems.indexOf(p.id) >= 0;
        return '<div class="mini-card' + (has ? '' : ' locked') + '" data-poem="' + p.id + '" data-ptype-card="' + U.esc(p.type || '诗') + '">' +
          '<b>' + U.esc(has ? p.title : '未得') + '</b><span>' +
          '<em class="poem-type-badge">' + U.esc(p.type || '诗') + '</em> ' +
          U.esc(has ? p.author : ((Data.place(p.place) || {}).hist || '')) + '</span></div>';
      }).join('') + '</div>';
    U.drawer({
      title: '诗囊',
      content: body,
      onMount: function (root) {
        U.$$('#poemTypeFilter [data-ptype]', root).forEach(function (btn) {
          btn.addEventListener('click', function () {
            U.$$('#poemTypeFilter [data-ptype]', root).forEach(function (b) { b.classList.toggle('active', b === btn); });
            var t = btn.dataset.ptype;
            U.$$('#poemGrid [data-ptype-card]', root).forEach(function (card) {
              card.style.display = (t === '全部' || card.dataset.ptypeCard === t) ? '' : 'none';
            });
          });
        });
        U.$$('[data-poem]', root).forEach(function (c) {
          c.addEventListener('click', function () {
            var p = Data.poem(c.dataset.poem);
            if (!p) return;
            var has = st.poems.indexOf(p.id) >= 0;
            if (!has) {
              U.modal({
                title: '未得的诗',
                body: '<p class="hint">这一首还在' + U.esc((Data.place(p.place) || {}).hist || '路上') + '的风里。走到那里，或入一次诗境。</p>',
                actions: [{ text: '知道了', kind: 'primary' }]
              });
              return;
            }
            U.modal({
              title: p.title,
              body: '<p class="meta">' + U.esc(p.author + ' · ' + (p.dynasty || (Data.campaign.dynasty || '宋')) + ' · ' +
                ((Data.place(p.place) || {}).hist || '') + '　考据：' + (p.certainty || '确证')) + '</p>' +
                '<div class="verse" style="font-family:var(--font-kai);line-height:2.1;letter-spacing:.08em;margin:12px 0">' +
                U.esc(p.text).replace(/\n/g, '<br>') + '</div>' +
                '<p>' + U.esc(p.plain || '') + '</p>' +
                '<p class="hint">' + U.esc(p.background || '') + '</p>' +
                '<p class="hint">' + U.esc(p.comment || '') + '</p>',
              actions: [{ text: '收起', kind: 'primary' }]
            });
          });
        });
      }
    });
  };

  /* ── 食货志 ── */
  var FOOD_CAT_LABEL = {
    staple: '主食·羹粥', meat: '肉肴', aquatic: '水产', veg: '蔬食', fruit: '水果·时令',
    seasonal: '时令风物',
    tea: '茶', wine: '酒·饮品', snack: '果子·市肆小食', home: '家食', banquet: '宴席',
    literati: '文人简食', folk: '乡野百姓', later: '后世回响', appendix: '宋代食风附编'
  };
  function foodState(f) {
    var st = State.get();
    if ((st.foodLog || []).some(function (l) { return l.foodId === f.id && l.action !== 'seen'; })) return 'tasted';
    if ((st.foods || []).indexOf(f.id) >= 0) return 'recorded';
    return 'locked';
  }
  function foodStateLabel(k) { return { locked: '未录', recorded: '已录', tasted: '已尝' }[k] || k; }

  function openFood(id) {
    var f = Data.food(id);
    if (!f) return;
    var st = State.get();
    var state = foodState(f);
    if (state === 'locked') {
      var pl0 = Data.place(f.place) || {};
      U.modal({
        title: '待访 · 食货未录',
        body: '<div class="food-detail locked"><p class="food-silhouette" aria-hidden="true">🍲</p>' +
          '<p>这一味还藏在' + U.esc(pl0.hist || pl0.name || '那段行旅') + '的风土与诗文里。</p>' +
          '<p class="hint">继续行旅、读诗、入诗境或完成食事选择，录得之后可见名称、原料与文献出处。</p></div>',
        actions: [{ text: '知道了', kind: 'primary' }]
      });
      return;
    }
    var pl = Data.place(f.place) || {};
    var src = f.source || {};
    var cats = (f.category || []).map(function (c) { return FOOD_CAT_LABEL[c] || c; }).join(' · ');
    var logs = (st.foodLog || []).filter(function (l) { return l.foodId === id; });
    var logText = logs.length ? logs.map(function (l) {
      var act = { seen: '录于典籍', bought: '采买', cooked: '烹制', tasted: '品尝', shared: '分食' }[l.action] || l.action;
      return '<li>' + U.esc(act) + (l.choice ? ' · ' + U.esc(l.choice) : '') + '</li>';
    }).join('') : '<li>仅录于诗文，未经游戏内食事。</li>';
    var relPoem = f.relatedPoem ? Data.poem(f.relatedPoem) : null;
    var relQuest = f.relatedQuest ? Data.sidequest(f.relatedQuest) : null;
    var actions = [{ text: '收好', kind: 'primary' }];
    if (pl && pl.id) actions.unshift({
      text: '在地图上查看', kind: 'ghost', onClick: function () {
        if (U.closeDrawer) U.closeDrawer();
        global.App.toMap();
        if (global.MapView && global.MapView.focusPlace) setTimeout(function () { global.MapView.focusPlace(pl.id); }, 160);
      }
    });
    U.modal({
      title: f.name,
      body: '<div class="food-detail" data-state="' + state + '">' +
        (f.image ? '<div class="food-detail-art"><img src="' + U.esc(f.image) + '" alt="' + U.esc(f.name) + '"></div>' : '') +
        '<p class="food-tags"><span class="food-state state-' + state + '">' + foodStateLabel(state) + '</span>' +
        '<span class="food-certainty cert-' + U.esc(f.certainty || '确证') + '">' + U.esc(f.certainty || '确证') + '</span>' +
        (f.gameReconstruction ? '<span class="food-recon">游戏化复原</span>' : '') +
        '<span class="food-cat">' + U.esc(cats) + '</span></p>' +
        '<p class="meta">' + U.esc([f.era, f.date, f.season, pl.hist || pl.name].filter(Boolean).join(' · ')) + '</p>' +
        (f.people && f.people.length ? '<p class="meta">相关人物：' + f.people.map(function (x) { return Data.personName(x); }).join('、') + '</p>' : '') +
        (f.diners && f.diners.length ? '<p class="meta">明确食者：' + f.diners.map(function (x) { return Data.personName(x); }).join('、') + '</p>' : '') +
        (f.ingredients && f.ingredients.length ? '<h5>物产与原料</h5><p>' + f.ingredients.map(U.esc).join('、') + '</p>' : '') +
        (f.method ? '<h5>制法与场景</h5><p>' + U.esc(f.method) + '</p>' : '') +
        (f.taste ? '<h5>滋味</h5><p>' + U.esc(f.taste) + '</p>' : '') +
        (f.occasion ? '<h5>场合</h5><p>' + U.esc(f.occasion) + '</p>' : '') +
        '<h5>文献出处</h5><blockquote class="food-quote">' + U.esc(src.quote || '') + '</blockquote>' +
        '<p class="hint">' + U.esc([src.work, src.locator, src.edition, src.evidenceType ? ('证据类型：' + src.evidenceType) : ''].filter(Boolean).join('　')) + '</p>' +
        (relPoem ? '<p class="meta">相关诗文：《' + U.esc(relPoem.title) + '》' + (State.has('poem', relPoem.id) ? '' : '（尚未收入诗囊）') + '</p>' : '') +
        (relQuest ? '<p class="meta">相关支线：' + U.esc(relQuest.name) + '</p>' : '') +
        (f.note ? '<h5>理解边界</h5><p class="hint">' + U.esc(f.note) + '</p>' : '') +
        '<h5>此卷食事记录</h5><ul class="food-log">' + logText + '</ul>' +
        '</div>',
      actions: actions
    });
  }

  T.openFood = openFood;

  T.foods = function (placeFilter) {
    var st = State.get();
    var filter = { state: 'all', cat: 'all', place: placeFilter || 'all' };
    function card(f) {
      var state = foodState(f);
      var pl = Data.place(f.place) || {};
      if (state === 'locked') {
        return '<div class="mini-card food-card locked" data-food="' + f.id + '">' +
          '<b>待访 · ' + U.esc(pl.hist || pl.name || '') + '</b><span>食货未录</span></div>';
      }
      var hasImg = !!f.image;
      return '<div class="mini-card food-card' + (hasImg ? ' has-img' : '') + '" data-food="' + f.id + '"' + (hasImg ? ' style="--food-img:url(\'' + U.esc(f.image) + '\')"' : '') + '>' +
        '<div class="food-card-overlay"></div>' +
        '<div class="food-card-text">' +
        '<b>' + U.esc(f.name) + '</b><span>' + U.esc(pl.hist || '') + ' · <i class="food-state state-' + state + '">' + foodStateLabel(state) + '</i>' +
        (f.certainty ? ' · ' + U.esc(f.certainty) : '') +
        '</span></div></div>';
    }
    function render(root) {
      var list = Data.foods.filter(function (f) {
        if (filter.place !== 'all' && f.place !== filter.place) return false;
        if (filter.state !== 'all' && foodState(f) !== filter.state) return false;
        if (filter.cat !== 'all' && (f.category || []).indexOf(filter.cat) < 0) return false;
        return true;
      });
      var grid = U.$('#foodGrid', root);
      grid.innerHTML = list.length ? list.map(card).join('') : '<p class="hint">这一筛下暂无条目。</p>';
      U.$$('[data-food]', grid).forEach(function (c) {
        c.addEventListener('click', function () { openFood(c.dataset.food); });
      });
    }
    var cats = {};
    Data.foods.forEach(function (f) { (f.category || []).forEach(function (c) { cats[c] = 1; }); });
    var catOptions = '<option value="all">全部分类</option>' + Object.keys(cats).map(function (c) {
      return '<option value="' + U.esc(c) + '">' + U.esc(FOOD_CAT_LABEL[c] || c) + '</option>';
    }).join('');
    var body = '<p class="hint">已录 ' + (st.foods || []).length + ' / ' + Data.foods.length +
      '；已尝 ' + Data.foods.filter(function (f) { return foodState(f) === 'tasted'; }).length +
      '。条目皆有文献出处，传说与笔记另作标注。</p>' +
      '<div class="food-filters">' +
      '<div class="seg" id="foodStateSeg"><button type="button" data-state="all" class="active">全部</button>' +
      '<button type="button" data-state="locked">未录</button><button type="button" data-state="recorded">已录</button>' +
      '<button type="button" data-state="tasted">已尝</button></div>' +
      '<select id="foodCatFilter" class="food-cat-select">' + catOptions + '</select></div>' +
      '<div class="card-grid" id="foodGrid" style="margin-top:10px"></div>';
    U.drawer({
      title: '食货志',
      content: body,
      onMount: function (root) {
        render(root);
        U.$$('#foodStateSeg button', root).forEach(function (b) {
          b.addEventListener('click', function () {
            filter.state = b.dataset.state;
            U.$$('#foodStateSeg button', root).forEach(function (x) { x.classList.toggle('active', x === b); });
            render(root);
          });
        });
        U.$('#foodCatFilter', root).addEventListener('change', function () { filter.cat = this.value; render(root); });
      }
    });
  };

  /* 人物 CG：地点与幻境相遇共同决定解锁状态 */
  function portraitBlock(personId) {
    var set = Data.portraits[personId];
    if (!set) return '';
    var first = set.variants.filter(function (v) { return v.id === set.default && Data.portraitStatus(personId, v).unlocked; })[0] ||
      set.variants.filter(function (v) { return Data.portraitStatus(personId, v).unlocked; })[0] || set.variants[0];
    return '<section class="portrait-viewer" data-person="' + personId + '">' +
      '<div class="portrait-stage"><img class="portrait-bg" src="' + first.src + '" alt="" aria-hidden="true">' +
      '<img class="portrait-main" src="' + first.src + '" alt="' + U.esc(set.name + ' · ' + first.scene) + '"></div>' +
      '<div class="portrait-caption"><b>' + U.esc(first.label + ' · ' + first.scene) + '</b><span>' + U.esc(set.companionText || '') + '</span></div>' +
      '<div class="tabs portrait-tabs">' + set.variants.map(function (v) {
        var status = Data.portraitStatus(personId, v);
        return '<button type="button" data-variant="' + v.id + '" class="' + (v.id === first.id ? 'active' : '') + (status.unlocked ? '' : ' locked') + '"' +
          ' title="' + U.esc(status.unlocked ? v.scene : status.reason) + '">' + U.esc(v.label + (status.unlocked ? '' : ' · 未解锁')) + '</button>';
      }).join('') + '</div></section>';
  }

  function bindPortrait(root, personId) {
    var set = Data.portraits[personId];
    if (!set) return;
    U.$$('[data-variant]', root).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = set.variants.filter(function (x) { return x.id === btn.dataset.variant; })[0];
        if (!v) return;
        var status = Data.portraitStatus(personId, v);
        if (!status.unlocked) { U.toast(status.reason); Audio.play('fail'); return; }
        var img = root.querySelector('.portrait-stage .portrait-main');
        if (img) { img.src = v.src; img.alt = set.name + ' · ' + v.scene; }
        var bg = root.querySelector('.portrait-stage .portrait-bg');
        if (bg) bg.src = v.src;
        var cap = root.querySelector('.portrait-caption b'); if (cap) cap.textContent = v.label + ' · ' + v.scene;
        U.$$('[data-variant]', root).forEach(function (b) { b.classList.toggle('active', b === btn); }); Audio.play('click');
      });
    });
  }

  /* ── 人物图鉴 ── */
  T.people = function () {
    var st = State.get();
    var body = '<p class="hint">已识 ' + st.people.length + ' / ' + Data.people.length + ' 人。走过他们的地方，名字就会亮。</p>' +
      '<div class="card-grid" style="margin-top:10px">' +
      Data.people.map(function (p) {
        var has = st.people.indexOf(p.id) >= 0;
        return '<div class="mini-card' + (has ? '' : ' locked') + '" data-person="' + p.id + '">' +
          '<b>' + U.esc(has ? p.name : '未识') + '</b><span>' + U.esc(has ? (p.tag || p.life || '') : '途中或遇') + '</span></div>';
      }).join('') + '</div>';
    U.drawer({
      title: '人物图鉴',
      content: body,
      onMount: function (root) {
        U.$$('[data-person]', root).forEach(function (c) {
          c.addEventListener('click', function () {
            var p = Data.person(c.dataset.person);
            if (!p) return;
            var has = st.people.indexOf(p.id) >= 0;
            if (!has) {
              U.modal({ title: '未识之人', body: '<p class="hint">还没遇见。往他待过的地方走一走。</p>', actions: [{ text: '知道了', kind: 'primary' }] });
              return;
            }
            var rel = (p.relations || []).map(function (r) {
              if (typeof r === 'string') return '<p class="meta">' + U.esc(r) + '</p>';
              var other = Data.person(r.to);
              return '<p class="meta">与' + U.esc(other ? other.name : (r.to || '')) + '：' + U.esc(r.text || '') + '</p>';
            }).join('');
            var acts = [];
            if (global.Dialogue && global.Dialogue.has({ person: p.id })) {
              acts.push({
                text: '聊两句', kind: 'ghost', onClick: function () {
                  setTimeout(function () { global.Dialogue.playRandom({ person: p.id }); }, 160);
                }
              });
            }
            acts.push({ text: '收起', kind: 'primary' });
            var personModal = U.modal({
              title: p.name,
              body: '<p class="meta">' + U.esc([p.alias, p.life].filter(Boolean).join(' · ')) + '</p>' +
                portraitBlock(p.id) +
                '<p>' + U.esc(p.brief || '') + '</p>' +
                (p.quote ? '<div class="verse" style="font-family:var(--font-kai);margin:10px 0">「' + U.esc(p.quote) + '」</div>' : '') +
                rel,
              actions: acts
            });
            bindPortrait(personModal.body, p.id);
          });
        });
      }
    });
  };

  /* ── 结局图鉴 ── */
  T.endings = function () {
    var list = State.endingStatus();
    var body = '<p class="hint">' + Data.endings.length + ' 种收束。条件不剧透关键选择，只给方向。</p>' +
      list.map(function (x) {
        var e = x.ending;
        return '<div class="ending-item' + (x.unlocked ? '' : ' locked') + '">' +
          (x.unlocked && e.cg ? '<button type="button" class="ending-thumb" data-ending="' + e.id + '"><img src="' + U.esc(e.cg) + '" alt="' + U.esc(e.name + '结局 CG') + '" loading="lazy"><span>查看结局 CG</span></button>' : '') +
          '<b>' + (x.unlocked ? U.esc(e.name) : '？？？') + '</b>' +
          '<span class="ei-type">' + U.esc(e.type || '') + '</span>' +
          '<p>' + U.esc(x.unlocked ? ('已解锁。' + (e.hint || '')) : ('未解锁 · ' + (e.hint || '条件未明'))) + '</p>' +
          (e.condText ? '<p class="ei-cond">解锁条件：' + U.esc(e.condText) + '</p>' : '') +
          (x.unlocked ? '<button class="linkish" data-ending="' + e.id + '">重读结局</button>' : '') +
          '</div>';
      }).join('');
    U.drawer({
      title: '结局图鉴',
      content: body,
      onMount: function (root) {
        U.$$('[data-ending]', root).forEach(function (b) {
          b.addEventListener('click', function () {
            var e = Data.ending(b.dataset.ending);
            if (e) T.showEnding(e, true);
          });
        });
      }
    });
  };

  /* ── 书签 / 回溯 ── */
  T.save = function () {
    var slots = [0, 1, 2].map(function (i) {
      var info = State.slotInfo(i);
      return '<div class="slot"><div class="sl-main">' +
        '<b>书签 ' + (i + 1) + '</b><span>' +
        (info ? U.esc(info.volume + ' · ' + info.chapter + ' · ' + info.place) + '<br>' + new Date(info.time).toLocaleString('zh-CN') : '空') +
        '</span></div><div class="sl-actions">' +
        '<button class="btn small" data-save="' + i + '">存入</button>' +
        (info ? '<button class="btn small ghost" data-load="' + i + '">读取</button>' +
          '<button class="btn small danger" data-del="' + i + '">清</button>' : '') +
        '</div></div>';
    }).join('');

    var st = State.get();
    var visits = st.history.slice(-14).reverse();
    var back = visits.map(function (h) {
      var ch = Data.chapter(h.chapter);
      var rec = Data.page(h.page);
      if (!ch || !rec) return '';
      return '<div class="row"><div class="r-main"><b>' + U.esc(ch.title) + '</b>' +
        '<span>第' + (rec.index + 1) + '页 · ' + new Date(h.at).toLocaleTimeString('zh-CN') + '</span></div>' +
        '<button class="btn small ghost" data-jump="' + h.page + '">回到这页</button></div>';
    }).join('') || '<p class="hint">还没有足迹。</p>';

    var branches = st.branchLog.slice(-12).reverse().map(function (b) {
      return '<div class="row"><div class="r-main"><b>' + U.esc(b.text) + '</b>' +
        '<span>' + new Date(b.at).toLocaleTimeString('zh-CN') + '</span></div></div>';
    }).join('') || '<p class="hint">还没有分岔。</p>';

    var body = '<h4 style="font-size:14px;color:var(--cinnabar);letter-spacing:.16em">三个书签位</h4>' +
      '<p class="hint">写入后覆盖原槽位。存档包含书目、诗章、支线与进度。</p>' + slots +
      '<h4 style="font-size:14px;color:var(--cinnabar);letter-spacing:.16em;margin-top:18px">章节回溯</h4>' +
      '<p class="hint">回到走过的页面（不撤回已得的诗章与数值）。</p>' + back +
      '<h4 style="font-size:14px;color:var(--cinnabar);letter-spacing:.16em;margin-top:18px">分支回看</h4>' +
      '<p class="hint">你选过的路。</p>' + branches;

    U.drawer({
      title: '书签与回溯',
      content: body,
      onMount: function (root) {
        U.$$('[data-save]', root).forEach(function (b) {
          b.addEventListener('click', function () {
            State.save(Number(b.dataset.save));
            U.toast('已存入书签 ' + (Number(b.dataset.save) + 1));
            T.save();
          });
        });
        U.$$('[data-load]', root).forEach(function (b) {
          b.addEventListener('click', function () {
            var i = Number(b.dataset.load);
            if (State.load(i)) {
              U.toast('已读取书签 ' + (i + 1));
              U.closeDrawer();
              global.App.toGame(State.get().chapterId, State.get().pageId);
            }
          });
        });
        U.$$('[data-del]', root).forEach(function (b) {
          b.addEventListener('click', function () {
            State.clearSlot(Number(b.dataset.del));
            U.toast('已清空');
            T.save();
          });
        });
        U.$$('[data-jump]', root).forEach(function (b) {
          b.addEventListener('click', function () {
            var pageId = b.dataset.jump;
            U.closeDrawer();
            var rec = Data.page(pageId);
            if (!rec) return;
            State.travel(pageId);
            global.App.toGame(rec.chapter.id, pageId);
          });
        });
      }
    });
  };

  /* ── 设置 ── */
  T.settings = function () {
    var s = State.settings();
    var body = '' +
      '<div class="row"><div class="r-main"><b>夜读</b><span>宣纸换灯下</span></div>' +
      '<button class="btn small" id="setTheme">' + (s.theme === 'night' ? '开' : '关') + '</button></div>' +
      '<div class="row"><div class="r-main"><b>音效</b><span>古琴、风铃、纸页，皆由 WebAudio 合成</span></div>' +
      '<button class="btn small" id="setAudio">' + (s.audio ? '开' : '关') + '</button></div>' +
      '<div class="row"><div class="r-main"><b>环境音</b><span>极轻的一声琴</span></div>' +
      '<button class="btn small" id="setAmbient">' + (s.ambient ? '开' : '关') + '</button></div>' +
      '<div class="row"><div class="r-main"><b>重新开始</b><span>清空当前进度，书签不动</span></div>' +
      '<button class="btn small danger" id="setReset">重来</button></div>' +
      '<hr style="border:0;border-top:1px solid var(--rule-2);margin:16px 0">' +
      '<p class="hint">苏轼诗文取公版可靠点校本（中华书局《苏轼诗集》《苏轼文集》《东坡乐府》等），' +
      '饮食条目逐条标注文献出处、引文与证据类型；宋人笔记与后世传说只作轶事层，争议处明确标注。' +
      '美术为原创水墨与 AI 辅助绘制，不扫描、不热链无权地图，不使用影视或游戏素材。</p>';

    U.drawer({
      title: '设置',
      content: body,
      onMount: function (root) {
        U.$('#setTheme', root).addEventListener('click', function () {
          var cur = S_theme();
          var next = cur === 'night' ? 'day' : 'night';
          State.setSettings({ theme: next });
          document.documentElement.setAttribute('data-theme', next);
          this.textContent = next === 'night' ? '开' : '关';
        });
        U.$('#setAudio', root).addEventListener('click', function () {
          var on = !Audio.enabled;
          Audio.setEnabled(on);
          State.setSettings({ audio: on });
          this.textContent = on ? '开' : '关';
        });
        U.$('#setAmbient', root).addEventListener('click', function () {
          var on = !Audio.ambientOn;
          Audio.ambient(on);
          State.setSettings({ ambient: on });
          this.textContent = on ? '开' : '关';
        });
        U.$('#setReset', root).addEventListener('click', function () {
          U.confirm({ title: '重新开始', desc: '当前进度会清空（书签保留），从定籍重来。确定？', okText: '重来', danger: true }).then(function (ok) {
            if (!ok) return;
            U.closeDrawer();
            global.App.startOrigin();
          });
        });
      }
    });

    function S_theme() {
      return document.documentElement.getAttribute('data-theme') || 'day';
    }
  };

  /* ── 支线 ── */
  function sqIsFantasy(sq) { return (sq.mode || '风土轶事') === '文学幻境'; }
  function sidequestReward(sq) {
    var fantasy = sqIsFantasy(sq);
    var modeName = sq.mode || '风土轶事';
    return { kicker: '支线完成 · ' + modeName, title: '收得 · ' + sq.name,
      subtitle: (Data.dungeon(sq.dungeon) || {}).name || (fantasy ? '三章幻境 · 纪念已收' : '三段行旅 · 纪念已收'), verse: fantasy ? '三章走完，幻境收边，手中的物件替人记着。' : '三段路走完，风物与人物都留在了物件里。',
      text: '获得：' + (sq.rewards || []).join('、'), image: sq.art, accent: sq.color || '#9c3b30', sound: 'reward', glyph: '藏',
      filename: sq.name + '-行旅纪念', continueText: '收进诗囊' };
  }
  function showSidequestCompletion(sq) {
    var opts = sidequestReward(sq);
    var fantasy = sqIsFantasy(sq);
    opts.onContinue = function () {
      U.modal({ title: '支线完成 · ' + sq.name,
        body: '<p>' + (fantasy ? '三章走完。' + U.esc(sq.name) + '的幻境收了边，只留下一件东西在你手里。' : '三段行旅走完，' + U.esc(sq.name) + '的人与风物已收入此卷。') + '</p><p class="hint">获得：' + U.esc((sq.rewards || []).join('、')) + '</p>' +
          (sq.dungeon ? '<p class="hint">副本「' + U.esc(Data.dungeon(sq.dungeon).name) + '」已开。</p>' : '<p class="hint">此段支线已经完成，可收起纪念或导出纪念卡。</p>'),
        actions: [
          { text: '导出纪念卡', kind: 'ghost', onClick: function () { Feedback.download(opts).catch(function () {}); return false; } },
          { text: '回书页', kind: 'ghost' }
        ].concat(sq.dungeon ? [{ text: '入副本', kind: 'primary', onClick: function () { T.openDungeon(sq.dungeon); } }] : [{ text: '收下', kind: 'primary' }]) });
    };
    Feedback.show(opts);
  }
  /* 挑战门槛：三数值不足则不可入 */
  var STAT_NAME = { ti: '体魄', qian: '财力', shiming: '诗名' };
  function gateLack(sq) {
    if (!sq || !sq.gate) return '';
    var s = State.get().stats, out = [];
    Object.keys(sq.gate).forEach(function (k) {
      var need = sq.gate[k], have = s[k] || 0;
      if (have < need) out.push(STAT_NAME[k] + '还差 ' + (need - have));
    });
    return out.join('、');
  }
  function gateLabel(sq) {
    if (!sq || !sq.gate) return '';
    return Object.keys(sq.gate).map(function (k) { return STAT_NAME[k] + sq.gate[k]; }).join(' · ');
  }
  /* 单选项的数值门槛（与支线总门槛一致的三数值口径） */
  function choiceLack(c) {
    if (!c || !c.cond) return '';
    var s = State.get().stats, out = [];
    Object.keys(c.cond).forEach(function (k) {
      var need = c.cond[k], have = s[k] || 0;
      if (typeof need === 'number' && have < need) out.push(STAT_NAME[k] + '还差 ' + (need - have));
    });
    return out.join('、');
  }
  T.openSidequest = function (id) {
    var sq = Data.sidequest(id); if (!sq) return;
    U.closeDrawer(); Data.encounterPeople('sidequest', id);
    var q = State.sq(id);
    if (q.done) {
      if (sq.dungeon) T.openDungeon(sq.dungeon);
      else showSidequestCompletion(sq);
      return;
    }
    /* 兼容两种字段：data 里写 gate（推荐）或旧字段 cond */
    var gate = sq.gate || sq.cond;
    var gateText = sq.gateText || '这一步不是寻常路。';
    var lack = '';
    if (gate) {
      var s = State.get().stats, out = [];
      Object.keys(gate).forEach(function (k) {
        var need = gate[k], have = s[k] || 0;
        if (have < need) out.push(STAT_NAME[k] + '还差 ' + (need - have));
      });
      lack = out.join('、');
    }
    if (lack) {
      var label = '';
      if (gate) label = Object.keys(gate).map(function (k) { return STAT_NAME[k] + gate[k]; }).join(' · ');
      U.modal({ title: '火候未到 · ' + sq.name,
        body: '<p>' + U.esc(gateText) + '</p>' +
          '<p class="hint">门槛：' + U.esc(label) + '</p>' +
          '<p class="hint">眼下' + U.esc(lack) + '。先去行路、读书、攒些盘缠，再来。</p>',
        actions: [{ text: '再去走走', kind: 'ghost' }] });
      return;
    }
    var ch = sq.chapters[q.step] || sq.chapters[sq.chapters.length - 1], body = U.el('div', '');
    body.innerHTML = '<p class="hint">' + U.esc(sq.triggerText || '') + '　（' + U.esc(sq.name) + ' · 第' + (q.step + 1) + ' / ' + sq.chapters.length + ' 章）</p>' +
      '<h4 style="margin:10px 0 6px;letter-spacing:.08em">' + U.esc(ch.title) + '</h4><p style="font-size:14px;line-height:2">' + U.esc(ch.text) + '</p>' +
      '<div id="sqChoices" style="display:grid;gap:8px;margin-top:12px"></div><p class="hint" style="margin-top:10px">' +
      (sqIsFantasy(sq) ? '此段为文学幻境，不写入正史；' : '此段为「' + U.esc(sq.mode || '风土轶事') + '」；') +
      '每次关键选择都可留下纪念卡。</p>';
    var api = U.modal({ title: '支线 · ' + sq.name, body: body, actions: [{ text: '先离开', kind: 'ghost' }] }), box = body.querySelector('#sqChoices');
    (ch.choices || []).forEach(function (c, i) {
      var cLack = choiceLack(c);
      var cLabel = '';
      if (c.cond) cLabel = Object.keys(c.cond).map(function (k) { return STAT_NAME[k] + c.cond[k]; }).join(' · ');
      var b = U.el('button', 'choice', '<span class="c-idx">' + (i + 1) + '</span><span class="c-text">' + U.esc(c.text) + '</span>' +
        (cLabel ? '<span class="c-cond">' + U.esc(cLabel) + (cLack ? '（' + U.esc(cLack) + '）' : '') + '</span>' : '')); b.type = 'button';
      if (cLack) b.classList.add('disabled');
      b.addEventListener('click', function () {
        if (choiceLack(c)) {
          U.toast('火候未到：' + choiceLack(c));
          return;
        }
        U.$$('button', box).forEach(function (x) { x.disabled = true; });
        State.apply(c.effect); q.step++; q.picks.push(c.text);
        if (q.step >= sq.chapters.length) {
          q.done = true; State.get().flags[sq.flag] = true;
          (sq.rewards || []).forEach(function (r) { State.collect('item', r); });
        }
        State.save(State.lastSlot());
        if (q.done && global.Book && Data.page(State.get().pageId)) Book.render(0);
        Feedback.show({ kicker: '关键选择 · ' + sq.name, title: c.text, subtitle: ch.title + ' · 第' + q.step + ' / ' + sq.chapters.length + ' 章',
          verse: ch.title, text: c.reply || '这一念落下，幻境随它改变。', image: sq.art, accent: c.color || sq.color || '#9c3b30',
          sound: c.sound || sq.sound || 'pluck', glyph: ch.title.slice(0, 1), filename: sq.name + '-' + ch.title + '-' + c.text,
          continueText: q.done ? '看看留下了什么' : '继续这段故事',
          onContinue: function () { api.close(); if (q.done) showSidequestCompletion(sq); else T.openSidequest(id); } });
      });
      box.appendChild(b);
    });
  };
  /* ── 副本 ── */
  T.openDungeon = function (id) {
    var d = Data.dungeon(id); if (!d) return;
    Data.encounterPeople('dungeon', id);
    var sq = Data.sidequest(d.sidequest) || {}, ds = State.dungeonState(id);
    var page = Math.min(ds.page || 0, (d.pages || []).length - 1), isLast = page >= (d.pages || []).length - 1, body = U.el('div', '');
    body.innerHTML = '<p class="hint">' + U.esc(d.name) + ' · 第' + (page + 1) + ' / ' + d.pages.length + ' 页</p>' +
      '<p style="font-size:14.5px;line-height:2.1;margin-top:10px">' + U.esc(d.pages[page]) + '</p>' + (isLast && !ds.done ? '<p class="hint" style="margin-top:12px">副本到此为止。奖励只领一次。</p>' : '');
    var actions = [];
    if (!isLast) actions.push({ text: '往下走', kind: 'primary', onClick: function () { ds.page = page + 1; State.save(State.lastSlot()); T.openDungeon(id); } });
    else if (!ds.done) actions.push({ text: '收下', kind: 'primary', onClick: function () {
      ds.done = true; var r = d.reward || {};
      if (r.items) r.items.forEach(function (it) { State.collect('item', it); }); if (r.stats) State.apply(r.stats);
      State.get().flags['dungeon_' + id] = true; State.save(State.lastSlot());
      var opts = { kicker: '副本通关 · 获得物品', title: '收得 · ' + ((r.items || [])[0] || d.name), subtitle: d.name,
        verse: r.poem || '', text: '获得：' + ((r.items || []).join('、') || '一段记不住的梦'), image: sq.art,
        accent: sq.color || '#9c3b30', sound: 'reward', glyph: '得', filename: d.name + '-通关纪念', continueText: '带着它醒来' };
      opts.onContinue = function () {
        U.modal({ title: '副本通关 · ' + d.name, body: '<p>' + U.esc(r.poem || '') + '</p><p class="hint">获得：' + U.esc((r.items || []).join('、') || '一段记不住的梦') + '</p>',
          actions: [{ text: '导出纪念卡', kind: 'ghost', onClick: function () { Feedback.download(opts).catch(function () {}); return false; } }, { text: '醒来', kind: 'primary' }] });
      };
      Feedback.show(opts);
    } });
    actions.push({ text: '退出', kind: 'ghost' }); U.modal({ title: '副本 · ' + d.name, body: body, actions: actions });
  };

  /* ── 结局展示 ── */
  /* 结局同游优先人物由 manifest.endingCompanions 声明，引擎不内置任何篇目专属 id */
  function endingPriority(eid) {
    var map = (Data.campaign && Data.campaign.endingCompanions) || {};
    return map[eid] || [];
  }
  function endingCompanions(e, rate) {
    var st = State.get();
    var limit = rate >= 90 ? 5 : rate >= 75 ? 4 : rate >= 55 ? 3 : rate >= 35 ? 2 : rate >= 15 ? 1 : 0;
    if (!limit) return [];
    var available = st.people.filter(function (id) { return Data.protagonists().indexOf(id) < 0 && Data.portraits[id]; });
    var preferred = endingPriority(e.id).filter(function (id) { return available.indexOf(id) >= 0; });
    var others = available.filter(function (id) { return preferred.indexOf(id) < 0; });
    return preferred.concat(others).filter(function (id, i, all) { return all.indexOf(id) === i; }).slice(0, limit);
  }
  function endingCameos(companions) {
    return companions.map(function (id) {
      var set = Data.portraits[id];
      var variant = set.variants.filter(function (v) { return v.id === set.default; })[0] || set.variants[0];
      return '<span class="ending-cameo"><img src="' + U.esc(variant.src) + '" alt="' + U.esc(set.name) + '"><b>' + U.esc(set.name) + '</b></span>';
    }).join('');
  }
  T.showEnding = function (e, replay) {
    var ov = U.$('#endingOverlay');
    var st = State.get();
    var newly = replay ? false : State.unlockEnding(e.id);
    if (!replay) State.save(State.lastSlot());
    var tiers = (global.Book && global.Book.statTiers) ? global.Book.statTiers(st.stats) : {};
    var rate = Math.round(State.collectRate() * 100);
    var companions = endingCompanions(e, rate);
    var cg = e.cg ? '<figure class="ending-cg"><div class="ending-cg-frame"><img class="ending-cg-image" src="' + U.esc(e.cg) + '" alt="' + U.esc(e.name + ' · 结局主画面') + '">' +
      (companions.length ? '<div class="ending-cg-cameos" aria-label="同游入镜角色">' + endingCameos(companions) + '</div>' : '') + '</div>' +
      '<figcaption>' + (companions.length ? '同游入镜 · ' + U.esc(companions.map(function (id) { return Data.portraits[id].name; }).join('、')) + '　收集率越高，越多故人与你同框。' : '结局主画面 · 继续收集故人行迹，即可邀他们同游入镜。') + '</figcaption></figure>' : '';
    ov.innerHTML = '<div class="ending-inner"><div class="ending-card">' +
      '<div class="ending-seal">终</div>' +
      '<h2 class="ending-name">' + U.esc(e.name) + '</h2>' +
      '<div class="ending-type">' + U.esc(e.type || '') + '　·　' + U.esc(e.id) + '</div>' + cg +
      '<div class="ending-text">' + U.esc(e.text || '').replace(/\n/g, '</p><p>') + '</div>' +
      '<div class="ending-poem">' + U.esc(e.lastPoem || '') + '</div>' +
      '<div class="ending-stats">' +
      '<span>诗名 · ' + U.esc(tiers.shiming || '') + '</span><span>财力 · ' + U.esc(tiers.qian || '') + '</span>' +
      '<span>体魄 · ' + U.esc(tiers.ti || '') + '</span><span>诗文收集 ' + rate + '%</span>' +
      '<span>诗章 ' + st.poems.length + '</span><span>食货 ' + (st.foods || []).length + '</span><span>支线 ' + Object.keys(st.sidequests).filter(function (k) { return st.sidequests[k].done; }).length + '/' + Data.sidequests.length + '</span>' +
      '</div>' +
      (newly ? '<p class="hint" style="margin-top:14px">结局已收入图鉴。</p>' : '') +
      '<div class="ending-foot">' +
      '<button class="btn" id="endGallery">结局图鉴</button>' +
      '<button class="btn ghost" id="endToc">回目录</button>' +
      '<button class="btn primary" id="endStay">再走一遍</button>' +
      '</div></div></div>';
    ov.hidden = false;
    Audio.play('chime');
    if (Data.campaign && Data.campaign.endingMusic) Audio.startMusic({ base: Data.campaign.endingMusic });
    U.$('#endGallery').addEventListener('click', function () { ov.hidden = true; T.endings(); });
    U.$('#endToc').addEventListener('click', function () { ov.hidden = true; global.App.toToc(); });
    U.$('#endStay').addEventListener('click', function () { ov.hidden = true; });
  };

  global.Tools = T;
  global.Ending = { show: function (e) { T.showEnding(e, false); } };
})(window);
