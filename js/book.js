/* book.js — 书页渲染、翻页、批注、行进 */
(function (global) {
  'use strict';

  var B = {};
  var el = {};
  var noteTab = 'poem';

  function cache() {
    el.book = U.$('#book');
    el.leafRight = U.$('#leafRight');
    el.story = U.$('#story');
    el.choices = U.$('#choices');
    el.chVol = U.$('#chVol');
    el.chTitle = U.$('#chTitle');
    el.chMeta = U.$('#chMeta');
    el.indicator = U.$('#pgIndicator');
    el.artFrame = U.$('#artFrame');
    el.artCaption = U.$('#artCaption');
    el.pageNoL = U.$('#pageNoLeft');
    el.pageNoR = U.$('#pageNoRight');
    el.marginTabs = U.$('#marginTabs');
    el.marginPanel = U.$('#marginPanel');
    el.talkBtn = U.$('#talkBtn');
    el.stEra = U.$('#stEra');
    el.stDate = U.$('#stDate');
    el.stPlace = U.$('#stPlace');
    el.stQian = U.$('#statQian');
    el.stTi = U.$('#statTi');
    el.stShiming = U.$('#statShiming');
    el.barTi = U.$('#barTi');
    el.barQian = U.$('#barQian');
    el.barShiming = U.$('#barShiming');
    el.whoBtn = U.$('#whoBtn');
    el.whoBtnImg = U.$('#whoBtnImg');
  }

  function chapter() { return Data.chapter(State.get().chapterId); }
  function page() {
    var rec = Data.page(State.get().pageId);
    return rec ? rec.page : null;
  }
  B.chapter = chapter;
  B.page = page;

  /* 三项数值的含蓄说法，不直接给数字 */
  var TIERS = {
    ti: [[15, '虚弱'], [35, '单薄'], [60, '尚健'], [85, '强健'], [105, '龙虎'], [121, '绝顶']],
    qian: [[30, '拮据'], [70, '清贫'], [110, '宽裕'], [160, '富足'], [200, '豪奢'], [241, '巨富']],
    shiming: [[10, '无名'], [30, '初闻'], [55, '渐起'], [80, '远播'], [100, '天下'], [121, '文宗']]
  };
  var STAT_MAX = { ti: 120, qian: 240, shiming: 120 };
  B.statRatio = function (stats, key) {
    return Math.max(0, Math.min(1, (stats[key] || 0) / STAT_MAX[key]));
  };
  B.statTiers = function (stats) {
    var out = {};
    Object.keys(TIERS).forEach(function (k) {
      var v = stats[k] || 0, list = TIERS[k], label = list[list.length - 1][1];
      for (var i = 0; i < list.length; i++) if (v < list[i][0]) { label = list[i][1]; break; }
      out[k] = label;
    });
    return out;
  };

  /* ── 状态栏 ── */
  B.updateStatus = function () {
    var st = State.get();
    var ch = chapter();
    if (!ch) return;
    var pl = Data.place(ch.place);
    el.stEra.textContent = ch.era || (Data.campaign && Data.campaign.dynasty) || '宋';
    el.stDate.textContent = ch.date || '';
    el.stPlace.textContent = pl ? (pl.hist + (pl.modern ? '·' + pl.modern : '')) : (ch.place || '');
    var tiers = B.statTiers(st.stats);
    el.stTi.textContent = tiers.ti;
    el.stQian.textContent = tiers.qian;
    el.stShiming.textContent = tiers.shiming;
    var bars = { ti: el.barTi, qian: el.barQian, shiming: el.barShiming };
    Object.keys(bars).forEach(function (k) {
      if (bars[k]) bars[k].style.width = (B.statRatio(st.stats, k) * 100).toFixed(1) + '%';
    });
    el.stTi.parentNode.title = '体魄 · 筋骨与气力（' + tiers.ti + '）';
    el.stQian.parentNode.title = '财力 · 盘缠与家底（' + tiers.qian + '）';
    el.stShiming.parentNode.title = '诗名 · 声名与人望（' + tiers.shiming + '）';
    var por = Data.portraitForChapter(ch.id, st.who);
    if (el.whoBtnImg && por) {
      el.whoBtnImg.src = por.variant.src;
      el.whoBtnImg.alt = por.character.name;
    }
    el.whoBtn.title = '本章主角：' + Data.personName(Data.chapterProtagonist(ch.id)) +
      '　当前视角：' + Data.personName(st.who) + '（点击切换）';
    el.whoBtn.setAttribute('aria-label', '切换视角，当前' + Data.personName(st.who));
  };

  /* ── 正文段落 ── */
  function paragraph(p) {
    if (typeof p === 'string') {
      var cls = '';
      if (/^「|^“/.test(p)) cls = ' class="dlg"';
      return '<p' + cls + '>' + inline(p) + '</p>';
    }
    if (p.verse) {
      return '<div class="verse">' + inline(p.verse) + (p.note ? '<small>' + U.esc(p.note) + '</small>' : '') + '</div>';
    }
    if (p.say) {
      return '<p class="dlg"><span class="say">' + U.esc(p.who || '旁白') + '：</span>' + inline(p.say) + '</p>';
    }
    return '<p>' + inline(p.text || '') + '</p>';
  }

  function inline(s) {
    var out = U.esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<span class="em">$1</span>');
    // 食物引用 [[food:id]] → 可点击弹出
    out = out.replace(/\[\[food:([a-zA-Z0-9_]+)\]\]/g, function (m, id) {
      var fd = Data.foods.find(function (f) { return f.id === id; });
      if (!fd) return '';
      return '<a class="inline-food" data-food="' + id + '" href="#" title="' + U.esc(fd.name) + '">' + U.esc(fd.name) + '</a>';
    });
    return out;
  }

  /* 绑定食物引用点击 */
  function bindInlineFoods(root) {
    if (!root) return;
    U.$$('.inline-food', root).forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (global.Tools && global.Tools.openFood) global.Tools.openFood(a.dataset.food);
      });
    });
  }

  /* ── 插画 ── */
  var ART = {
    snow: 'assets/paintings/ink-snow.svg',
    river: 'assets/paintings/ink-river.svg',
    moon: 'assets/paintings/ink-moon.svg',
    city: 'assets/paintings/ink-city.svg',
    mountain: 'assets/paintings/ink-mountain.svg',
    bamboo: 'assets/paintings/ink-bamboo.svg'
  };

  function artKey(ch, pg) {
    var k = (pg && pg.art) || (ch && ch.art) || 'mountain';
    return ART[k] ? k : 'mountain';
  }

  function renderArt(ch, pg) {
    var portrait = pg && pg.artImage ? null : Data.portraitForChapter(ch.id, State.get().who);
    el.artFrame.classList.toggle('has-portrait', !!portrait);
    var key = artKey(ch, pg);
    var pl = Data.place(ch.place);
    if (pg && pg.artImage) {
      el.artFrame.innerHTML = '<img class="portrait-img campaign-art" src="' + U.esc(pg.artImage) + '" alt="' + U.esc(pg.caption || '篇章特辑插画') + '">';
    } else if (portrait) {
      el.artFrame.innerHTML =
        '<img class="portrait-img" src="' + portrait.variant.src + '" alt="' +
        U.esc(portrait.character.name + ' · ' + portrait.variant.scene + '，' + portrait.character.companionText) + '">';
    } else {
      el.artFrame.innerHTML =
        '<img src="' + (ch.image || ART[key]) + '" alt="水墨诗境原图" onerror="this.style.display=\'none\'">';
    }
    var cap = (pg && pg.caption) || (pl ? pl.poem : '') || '';
    var placeName = pl ? (pl.hist + ' · ' + pl.modern) : '';
    el.artCaption.innerHTML = (cap ? '<span class="art-poem">' + U.esc(cap) + '</span>' : '') +
      (placeName ? '<br><span class="art-place">' + U.esc(placeName) + '</span>' : '') +
      (portrait ? '<br><span class="art-person">' + U.esc(portrait.character.name + ' · ' +
        portrait.variant.label + '／' + portrait.variant.scene + '　' + portrait.character.companionText) + '</span>' : '');
  }

  /* ── 批注 ── */
  function noteOf(pg) {
    if (!pg) return null;
    var n = pg.note || {};
    var ch = chapter();
    var pl = ch ? Data.place(ch.place) : null;
    var out = {
      poem: n.poem || (pl ? pl.poem : ''),
      yine: n.yine || '',
      geo: n.geo || (pl ? [pl.lu || pl.dao, pl.zhou || pl.jun, (pl.mountains || []).join('、')].filter(Boolean).join(' · ') : ''),
      gushi: n.gushi || ''
    };
    return out;
  }

  function renderMargin(pg) {
    var n = noteOf(pg) || {};
    var label = { poem: '诗章', yine: '雅趣', geo: '地理', gushi: '典故' }[noteTab];
    var text = n[noteTab];
    el.marginPanel.innerHTML =
      '<h4>' + label + '</h4>' +
      (text ? '<div>' + U.esc(text) + '</div>' : '<div class="mp-label">此处无批注，且听风过。</div>');
    U.$$('#marginTabs button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.note === noteTab);
    });
  }

  /* ── 选项 ── */
  function branchEl(b, i) {
    var st = State.get();
    var ok = true, why = '';
    if (b.cond) {
      if (typeof b.cond.qian === 'number' && st.stats.qian < b.cond.qian) { ok = false; why = '财力不足'; }
      if (typeof b.cond.ti === 'number' && st.stats.ti < b.cond.ti) { ok = false; why = '体魄不支'; }
      if (typeof b.cond.shiming === 'number' && st.stats.shiming < b.cond.shiming) { ok = false; why = '诗名未至'; }
      if (typeof b.cond.foods === 'number' && (st.foods || []).length < b.cond.foods) { ok = false; why = '食货未备'; }
      if (typeof b.cond.realms === 'number' && st.realms.length < b.cond.realms) { ok = false; why = '诗境未至'; }
      if (b.cond.flags) {
        b.cond.flags.forEach(function (f) { if (!st.flags[f]) { ok = false; why = '时机未到'; } });
      }
      if (b.cond.notFlags) {
        b.cond.notFlags.forEach(function (f) { if (st.flags[f]) { ok = false; why = '此事已了'; } });
      }
      if (b.cond.anyFlags && !b.cond.anyFlags.some(function (f) { return st.flags[f]; })) { ok = false; why = '时机未到'; }
    }
    var btn = U.el('button', 'choice',
      '<span class="c-idx">' + (i + 1) + '</span>' +
      '<span class="c-text">' + U.esc(b.text) + '</span>' +
      (ok ? '' : '<span class="c-cond">' + U.esc(why || '不可选') + '</span>'));
    btn.type = 'button';
    btn.disabled = !ok;
    btn.addEventListener('click', function () {
      Audio.play('pluck');
      applyBranch(b);
    });
    return btn;
  }

  function applyBranch(b) {
    var notes = State.apply(b.effect);
    State.logBranch(b.id, b.text);
    if (notes.length) U.toast(notes.join(' · '));
    if (b.reply) U.toast(b.reply);
    if (b.flagText && b.effect && b.effect.flags) {
      b.effect.flags.forEach(function (f) { if (String(f).indexOf('ending') === 0) U.toast(b.flagText); });
    }
    if (b.next === '#end') {
      B.chapterEnd();
    } else if (b.next && b.next !== '#stay') {
      goTo(b.next, 1);
    } else {
      B.render();
    }
  }

  /* ── 渲染 ── */
  B.render = function (dir) {
    var ch = chapter();
    var pg = page();
    if (!ch || !pg) { U.toast('书页散佚，回到目录看看', 'err'); return; }

    var idx = (ch.pages || []).indexOf(pg);
    el.chVol.textContent = ch.volume + ' · ' + ch.volumeTitle + (ch.line ? ' · ' + ch.line : '');
    el.chTitle.textContent = ch.title;
    var pl = Data.place(ch.place);
    el.chMeta.textContent = [ch.era, ch.date, pl ? pl.hist : ''].filter(Boolean).join(' · ');

    var html = (pg.text || []).map(paragraph).join('');
    if (pg.verse && pg.verse.length) {
      html += pg.verse.map(function (v) { return '<div class="verse">' + inline(v) + '</div>'; }).join('');
    }
    el.story.innerHTML = html;
    el.story.scrollTop = 0;
    bindInlineFoods(el.story);

    el.choices.innerHTML = '';
    var branches = Data.branchesOfPage(pg.id);
    branches.forEach(function (b, i) { el.choices.appendChild(branchEl(b, i)); });

    var shownRealm = {};
    function addRealmChoice(r) {
      shownRealm[r.id] = true;
      var done = State.has('realm', r.id);
      var rb = U.el('button', 'choice', '<span class="c-idx">境</span><span class="c-text">' +
        (done ? '再入诗境 · ' : '入诗境 · ') + U.esc(r.name) + '</span>' +
        '<span class="c-cond">' + U.esc(r.type || '诗境') + '</span>');
      rb.type = 'button';
      rb.addEventListener('click', function () { global.Realm.enter(r.id); });
      el.choices.appendChild(rb);
    }

    var shownSq = {};
    function addSqChoice(sq) {
      shownSq[sq.id] = true;
      var done = State.get().flags[sq.flag];
      var sb = U.el('button', 'choice', '<span class="c-idx">支</span><span class="c-text">' +
        (done ? (sq.dungeon ? '再入副本 · ' : '回看支线 · ') : '支线 · ') + U.esc(sq.name) + '</span>' +
        '<span class="c-cond">' + U.esc(sq.mode || '支线') + '</span>');
      sb.type = 'button';
      sb.addEventListener('click', function () { global.Tools.openSidequest(sq.id); });
      el.choices.appendChild(sb);
    }

    if (pg.realm) {
      var r = Data.realm(pg.realm);
      if (r) addRealmChoice(r);
    }

    (pg.sidequests || []).forEach(function (sqId) {
      var sq = Data.sidequest(sqId);
      if (sq) addSqChoice(sq);
    });

    /* 末页把本地未走完的诗境与支线一并列出，主线一处不落 */
    if (pg.next === '#end') {
      var endPlaces = ch.places || [ch.place];
      endPlaces.forEach(function (pid) {
        Data.sidequestsOfPlace(pid, ch.id).forEach(function (sq) {
          if (!shownSq[sq.id]) addSqChoice(sq);
        });
        Data.realmsOfPlace(pid).forEach(function (rn) {
          /* 只列出属于当前章节的诗境，避免同 place 多章重复 */
          if (rn.chapter && rn.chapter !== ch.id) return;
          if (!shownRealm[rn.id]) addRealmChoice(rn);
        });
      });
    }

    if (pg.next === '#end' && !branches.length) {
      var isFinal = !Data.nextChapter(ch.id);
      var endBtn = U.el('button', 'choice', '<span class="c-idx">终</span><span class="c-text">' +
        (isFinal ? '合上这一卷' : '本章终') + '</span>');
      endBtn.type = 'button';
      endBtn.addEventListener('click', function () { B.chapterEnd(); });
      el.choices.appendChild(endBtn);
    }

    el.indicator.textContent = (idx + 1) + ' / ' + (ch.pages || []).length;
    el.pageNoL.textContent = '卷之 ' + (ch.volume || '');
    el.pageNoR.textContent = (ch.no || '') + (idx >= 0 ? ' · 第' + (idx + 1) + '页' : '');

    renderArt(ch, pg);
    renderMargin(pg);
    B.updateStatus();
    refreshTalkBtn(ch);

    if (dir) turnAnim(dir, function () {});
  };

  /* 闲话按钮：当前地点还有可听台词时出现 */
  function refreshTalkBtn(ch) {
    if (!el.talkBtn || !global.Dialogue) return;
    var has = global.Dialogue.has({ place: ch && ch.place });
    el.talkBtn.hidden = !has;
    el.talkBtn.title = has ? '听他们说话' : '';
  }

  function turnAnim(dir, after) {    var leaf = el.leafRight;
    var sheet = U.el('div', 'flip-sheet' + (dir < 0 ? ' rev' : ''));
    var clone = leaf.querySelector('.leaf-inner').cloneNode(true);
    sheet.appendChild(clone);
    leaf.appendChild(sheet);
    Audio.play('page');
    setTimeout(function () {
      sheet.remove();
      if (after) after();
    }, 640);
  }

  /* 带翻页动画的跳转：先克隆旧页，再渲染新页 */
  function goTo(pageId, dir) {
    var rec = Data.page(pageId);
    if (!rec) { U.toast('去路未开', 'err'); return; }
    var leaf = el.leafRight;
    var sheet = U.el('div', 'flip-sheet' + (dir < 0 ? ' rev' : ''));
    sheet.appendChild(leaf.querySelector('.leaf-inner').cloneNode(true));
    leaf.appendChild(sheet);
    Audio.play('page');
    State.travel(pageId);
    B.render(0);
    setTimeout(function () { sheet.remove(); }, 660);
  }
  B.goTo = goTo;

  B.next = function () {
    var ch = chapter(), pg = page();
    if (!ch || !pg) return;
    if (pg.next === '#end') { B.chapterEnd(); return; }
    if (pg.next) { goTo(pg.next, 1); return; }
    var i = ch.pages.indexOf(pg);
    if (i + 1 < ch.pages.length) goTo(ch.pages[i + 1].id, 1);
    else B.chapterEnd();
  };

  B.prev = function () {
    var ch = chapter(), pg = page();
    if (!ch || !pg) return;
    var i = ch.pages.indexOf(pg);
    if (i > 0) goTo(ch.pages[i - 1].id, -1);
    else U.toast('已是本章第一页');
  };

  /* ── 章节结束 ── */
  B.chapterEnd = function () {
    var ch = chapter();
    if (!ch) return;
    var nextCh = Data.nextChapter(ch.id);
    if (!nextCh) {
      State.get().flags.main_done = true;
      State.collect('place', ch.place);
      var ending = State.resolveEnding();
      if (ending) { global.Ending.show(ending); return; }
    }
    var body = U.el('div', '');
    body.innerHTML =
      '<p class="hint">' + U.esc(ch.volume + ' · ' + ch.volumeTitle + ' · ' + ch.title) + '　终</p>' +
      '<p>这一页的墨还没干。你可以继续往前走，也可以回头再看一眼。</p>';
    var api = U.modal({
      title: '本章终',
      body: body,
      actions: [
        { text: '回目录', kind: 'ghost', onClick: function () { global.App.toToc(); } },
        {
          text: nextCh ? '继续：' + nextCh.title : '去舆图',
          kind: 'primary',
          onClick: function () {
            if (nextCh) {
              State.get().flags['done_' + ch.id] = true;
              State.save(State.lastSlot());
              goTo(nextCh.pages[0].id, 1);
            } else {
              global.App.toMap();
            }
          }
        }
      ]
    });
    return api;
  };

  /* ── 打开章节 ── */
  B.open = function (chapterId, pageId) {
    var ch = Data.chapter(chapterId);
    if (!ch) return false;
    var target = pageId;
    var rec = target ? Data.page(target) : null;
    if (!rec || rec.chapter.id !== ch.id) target = (ch.pages && ch.pages[0] && ch.pages[0].id) || null;
    if (!target) return false;
    State.travel(target);
    /* 换章时立绘与视角跟随本章主角 */
    State.get().who = Data.chapterProtagonist(ch.id);
    B.render(0);
    return true;
  };

  /* ── 批注交互 ── */
  function bind() {
    U.$$('#marginTabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (noteTab === b.dataset.note && el.marginPanel.classList.contains('open')) {
          el.marginPanel.classList.remove('open');
          b.classList.remove('active');
          return;
        }
        noteTab = b.dataset.note;
        el.marginPanel.classList.add('open');
        renderMargin(page());
      });
    });
    U.$('#prevBtn').addEventListener('click', function () { B.prev(); });
    U.$('#nextBtn').addEventListener('click', function () { B.next(); });
    if (el.talkBtn) {
      el.talkBtn.addEventListener('click', function () {
        var ch = chapter();
        if (!global.Dialogue) return;
        if (!global.Dialogue.playRandom({ place: ch && ch.place })) U.toast('此处无人说话');
        refreshTalkBtn(ch);
      });
    }

    document.addEventListener('keydown', function (e) {
      if (document.body.dataset.screen !== 'game') return;
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (U.$('.modal-mask') || U.$('#realmOverlay:not([hidden])')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); B.prev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); B.next(); }
      else if (e.key === 'Enter') {
        var c = el.choices.querySelector('.choice:not([disabled])');
        if (c) { e.preventDefault(); c.click(); }
      } else if (/^[1-9]$/.test(e.key)) {
        var list = el.choices.querySelectorAll('.choice');
        var pick = list[parseInt(e.key, 10) - 1];
        if (pick && !pick.disabled) { e.preventDefault(); pick.click(); }
      }
    });

    var sx = 0, sy = 0;
    el.book.addEventListener('touchstart', function (e) {
      if (!e.touches || !e.touches[0]) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    }, { passive: true });
    el.book.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      var dx = e.changedTouches[0].clientX - sx;
      var dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        if (dx < 0) B.next(); else B.prev();
      }
    }, { passive: true });
  }

  B.init = function () {
    cache();
    bind();
  };

  global.Book = B;
})(window);
