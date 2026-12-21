/* realm.js — 水墨诗境、意象反馈与诗意卡 */
(function (global) {
  'use strict';
  var R = {}, overlay, cur = null, picked = null, activeCards = [], lastDecks = {};
  function close() {
    Audio.stopMusic();
    overlay.classList.remove('in');
    setTimeout(function () { overlay.hidden = true; overlay.innerHTML = ''; }, 420);
  }
  function syncRealmMusic() {
    var b = U.$('#realmMusicToggle', overlay);
    if (!b) return;
    b.classList.toggle('muted', Audio.musicMuted);
    b.setAttribute('aria-pressed', Audio.musicMuted ? 'true' : 'false');
    b.setAttribute('aria-label', Audio.musicMuted ? '取消静音' : '音乐静音');
  }
  function shell(inner) {
    overlay.innerHTML = '<button type="button" class="realm-music-toggle" id="realmMusicToggle" aria-label="音乐静音" aria-pressed="false">🎵</button>' +
      '<div class="realm-scroll">' + inner + '</div>';
    U.$('#realmMusicToggle', overlay).addEventListener('click', function () { Audio.toggleMusic(); syncRealmMusic(); });
    syncRealmMusic();
    Audio.syncMusicButton();
    overlay.scrollTop = 0;
  }
  function header(r) {
    var place = Data.place(r.place) || {};
    return (r.art ? '<div class="realm-art"><img src="' + U.esc(r.art) + '" alt="' + U.esc(r.name + '国风意境') + '"><span class="realm-art-caption">' + U.esc((place.hist || '') + ' · 一境一画') + '</span></div>' : '') +
      '<div class="realm-kicker">诗 境 · ' + U.esc(r.type) + '</div><h2 class="realm-title">' + U.esc(r.name) + '</h2>' +
      '<div class="realm-type">' + U.esc(r.entry || '驻足') + '　·　' + U.esc(place.hist || '') + '</div>' +
      '<p class="realm-scene">' + U.esc(r.scene || '') + '</p><div class="realm-lines">' + (r.lines || []).map(function (l) { return '<div class="realm-line">' + U.esc(l) + '</div>'; }).join('') + '</div>';
  }
  function selectedCard() { return activeCards.filter(function (c) { return c.id === picked; })[0] || activeCards[0]; }
  function drawCards(r) {
    var pool = (r.cards || []).slice(), deck = [], key = '', previous = lastDecks[r.id] || '';
    for (var attempt = 0; attempt < 8; attempt++) {
      var shuffled = pool.slice();
      for (var i = shuffled.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1)), tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp;
      }
      deck = shuffled.slice(0, 3);
      key = deck.map(function (c) { return c.id; }).sort().join('|');
      if (key !== previous || pool.length <= 3) break;
    }
    lastDecks[r.id] = key;
    return deck;
  }
  function feedbackOptions(card) {
    var r = cur, place = Data.place(r.place) || {};
    return { kicker: '意象选择 · ' + r.type, title: card.name + ' · 意象浮现', subtitle: r.name + ' · ' + (place.hist || ''), verse: r.lines,
      text: card.text, image: r.art, accent: card.color || '#9c3b30', sound: card.sound || 'pluck', glyph: card.name,
      filename: r.name + '-' + card.name, continueText: '带着它前行' };
  }
  function stepPick() {
    var r = cur;
    shell(header(r) + '<p class="realm-prompt">' + U.esc(r.prompt || '山川风物在眼前凝聚。择一枚意象，叩响诗境。') + '</p>' +
      '<div class="realm-deck-note">三枚意象 · 本次各不重复</div><div class="realm-cards">' + activeCards.map(function (c) {
        return '<button class="realm-card" data-card="' + c.id + '" style="--card-accent:' + U.esc(c.color || '#9c3b30') + '"><span class="rc-char">' + U.esc(c.name) + '</span><span class="rc-say">' + U.esc(c.text || '') + '</span></button>';
      }).join('') + '</div><div class="realm-foot"><button class="btn ghost" id="realmLeave">不入了</button></div>');
    U.$$('.realm-card', overlay).forEach(function (b) {
      b.addEventListener('click', function () {
        picked = b.dataset.card;
        Audio.selectCardMusic(picked);
        U.$$('.realm-card', overlay).forEach(function (x) { x.disabled = true; });
        b.classList.add('picked');
        var opts = feedbackOptions(selectedCard()); opts.onContinue = stepTalk; Feedback.show(opts);
      });
    });
    var leave = U.$('#realmLeave'); if (leave) leave.addEventListener('click', close);
  }
  function stepTalk() {
    var r = cur, card = selectedCard(), echo = State.has('realm', r.id);
    var lines = (r.dialogue || []).filter(function (d) { return !d.card || d.card === picked || d.card === '*'; });
    shell(header(r) + '<div class="realm-dialogue">' +
      (echo ? '<div class="realm-say"><span class="who">旧梦</span><span class="what">' + U.esc(r.echo || '又是你。这回带酒了吗？') + '</span></div>' : '') +
      lines.map(function (d, i) { return '<div class="realm-say" style="animation-delay:' + (0.15 + i * 0.35) + 's"><span class="who">' + U.esc(d.who || '诗魂') + '</span><span class="what">' + U.esc(d.say || '') + '</span></div>'; }).join('') +
      (card ? '<div class="realm-say" style="animation-delay:.2s"><span class="who">你</span><span class="what">你把「' + U.esc(card.name) + '」引入此景。' + U.esc(card.text || '') + '</span></div>' : '') +
      '</div><div class="realm-foot"><button class="btn primary" id="realmDone">' + (echo ? '谢过诗魂' : '接住这一句') + '</button></div>');
    U.$('#realmDone').addEventListener('click', stepReward);
  }
  function stepReward() {
    var r = cur, already = State.has('realm', r.id), reward = r.reward || {};
    var poem = reward.poem ? Data.poem(reward.poem) : null, notes = [], opts = feedbackOptions(selectedCard());
    if (!already) {
      State.collect('realm', r.id); if (poem) State.collect('poem', poem.id); if (reward.soul) State.collect('soul', reward.soul);
      if (reward.food) State.collect('food', reward.food);
      notes = State.apply(reward.stats || {}); if (reward.item) State.collect('item', reward.item);
    }
    State.save(State.lastSlot());
    opts.kicker = already ? '旧境重游 · 诗意依旧' : '诗境完成 · ' + (reward.soul || '诗心');
    opts.title = already ? '再会 · ' + r.name : '收得 · ' + (reward.soul || '诗心');
    opts.verse = poem ? poem.text.split('。').slice(0, 2).filter(Boolean).join('。') + '。' : r.lines;
    opts.text = already ? (r.echo || '诗魂笑而不语，只把旧景重新展开。') : '《' + (poem ? poem.title : r.name) + '》已收入诗囊。' + (notes.length ? '　' + notes.join('，') + '。' : '');
    opts.sound = already ? 'chime' : 'reward'; opts.continueText = '收好诗意';
    opts.onContinue = function () { renderReward(already, poem, notes, opts); };
    Feedback.show(opts);
  }
  function renderReward(already, poem, notes, cardOptions) {
    var r = cur, reward = r.reward || {};
    shell(header(r) + '<div class="realm-reward">' + (already ? '<b>旧境重游</b><br>' + U.esc(r.echo || '诗魂笑而不语，只把月亮推给你。') :
      '<b>得诗魂 · ' + U.esc(reward.soul || '诗心') + '</b><br>' + (poem ? '《' + U.esc(poem.title) + '》已收入诗囊<br>' : '') +
      (notes.length ? notes.join('　') + '<br>' : '') + '<span class="hint">' + U.esc(r.failText || '') + '</span>') + '</div>' +
      (poem ? '<div class="realm-dialogue"><div class="realm-say"><span class="who">' + U.esc(poem.author) + '</span><span class="what">' + U.esc(poem.text.split('。')[0] + '。') + '</span></div></div>' : '') +
      '<div class="realm-foot"><button class="btn ghost" id="realmAgain">再看一眼</button><button class="btn ghost" id="realmExport">导出诗意卡</button><button class="btn primary" id="realmOut">出景</button></div>');
    U.$('#realmOut').addEventListener('click', function () {
      close(); State.save(State.lastSlot()); if (global.Book && Data.page(State.get().pageId)) Book.updateStatus();
    });
    U.$('#realmAgain').addEventListener('click', stepTalk);
    U.$('#realmExport').addEventListener('click', function () { Feedback.download(cardOptions).catch(function () {}); });
  }
  R.enter = function (id) {
    var r = Data.realm(id); if (!r) { U.toast('此处无诗境'); return; }
    cur = r; picked = null; activeCards = drawCards(r); Data.encounterPeople('realm', id);
    if (!overlay) overlay = U.$('#realmOverlay');
    overlay.hidden = false; overlay.scrollTop = 0; Audio.play('enter'); Audio.startMusic(r.music);
    requestAnimationFrame(function () { overlay.classList.add('in'); }); stepPick();
  };
  R.init = function () { overlay = U.$('#realmOverlay'); };
  global.Realm = R;
})(window);
