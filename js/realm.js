/* realm.js — 水墨诗境 */
(function (global) {
  'use strict';

  var R = {};
  var overlay, cur = null, picked = null;

  function close() {
    overlay.classList.remove('in');
    setTimeout(function () {
      overlay.hidden = true;
      overlay.innerHTML = '';
    }, 420);
  }

  function shell(inner) {
    overlay.innerHTML = '<div class="realm-scroll">' + inner + '</div>';
  }

  function header(r) {
    return '' +
      '<div class="realm-kicker">诗 境 · ' + U.esc(r.type) + '</div>' +
      '<h2 class="realm-title">' + U.esc(r.name) + '</h2>' +
      '<div class="realm-type">' + U.esc(r.entry || '驻足') + '　·　' + U.esc((Data.place(r.place) || {}).tang || '') + '</div>' +
      '<p class="realm-scene">' + U.esc(r.scene || '') + '</p>' +
      '<div class="realm-lines">' + (r.lines || []).map(function (l) {
        return '<div class="realm-line">' + U.esc(l) + '</div>';
      }).join('') + '</div>';
  }

  function stepPick() {
    var r = cur;
    shell(header(r) +
      '<p class="realm-prompt">水面上浮起几张意象。你伸手，取一张。</p>' +
      '<div class="realm-cards">' + (r.cards || []).map(function (c) {
        return '<button class="realm-card" data-card="' + c.id + '">' +
          '<span class="rc-char">' + U.esc(c.name) + '</span>' +
          '<span class="rc-say">' + U.esc(c.text || '') + '</span>' +
          '</button>';
      }).join('') + '</div>' +
      '<div class="realm-foot"><button class="btn ghost" id="realmLeave">不入了</button></div>');

    U.$$('.realm-card', overlay).forEach(function (b) {
      b.addEventListener('click', function () {
        picked = b.dataset.card;
        b.classList.add('picked');
        Audio.play('pluck');
        setTimeout(stepTalk, 260);
      });
    });
    var leave = U.$('#realmLeave');
    if (leave) leave.addEventListener('click', close);
  }

  function stepTalk() {
    var r = cur;
    var lines = (r.dialogue || []).filter(function (d) {
      return !d.card || d.card === picked || d.card === '*';
    });
    var card = (r.cards || []).filter(function (c) { return c.id === picked; })[0];
    var echo = State.has('realm', r.id);
    shell(header(r) +
      '<div class="realm-dialogue">' +
      (echo ? '<div class="realm-say"><span class="who">旧梦</span><span class="what">' +
        U.esc(r.echo || '又是你。这回带酒了吗？') + '</span></div>' : '') +
      lines.map(function (d, i) {
        return '<div class="realm-say" style="animation-delay:' + (0.15 + i * 0.35) + 's">' +
          '<span class="who">' + U.esc(d.who || '诗魂') + '</span>' +
          '<span class="what">' + U.esc(d.say || '') + '</span></div>';
      }).join('') +
      (card ? '<div class="realm-say" style="animation-delay:.2s"><span class="who">你</span>' +
        '<span class="what">你把「' + U.esc(card.name) + '」放在水面上。' + U.esc(card.text || '') + '</span></div>' : '') +
      '</div>' +
      '<div class="realm-foot"><button class="btn primary" id="realmDone">' +
      (echo ? '谢过诗魂' : '接住这一句') + '</button></div>');
    U.$('#realmDone').addEventListener('click', stepReward);
  }

  function stepReward() {
    var r = cur;
    var already = State.has('realm', r.id);
    var reward = r.reward || {};
    var poem = reward.poem ? Data.poem(reward.poem) : null;
    var notes = [];

    if (!already) {
      State.collect('realm', r.id);
      if (poem) State.collect('poem', poem.id);
      if (reward.soul) State.collect('soul', reward.soul);
      notes = State.apply(reward.stats || {});
      if (reward.item) State.collect('item', reward.item);
      Audio.play('reward');
    } else {
      Audio.play('chime');
    }

    shell(header(r) +
      '<div class="realm-reward">' +
      (already
        ? '<b>旧境重游</b><br>' + U.esc(r.echo || '诗魂笑而不语，只把月亮推给你。')
        : '<b>得诗魂 · ' + U.esc(reward.soul || '诗心') + '</b><br>' +
          (poem ? '《' + U.esc(poem.title) + '》已收入诗囊<br>' : '') +
          (notes.length ? notes.join('　') + '<br>' : '') +
          '<span class="hint">' + U.esc(r.failText || '') + '</span>') +
      '</div>' +
      (poem ? '<div class="realm-dialogue"><div class="realm-say"><span class="who">' + U.esc(poem.author) + '</span>' +
        '<span class="what">' + U.esc(poem.text.split('。')[0] + '。') + '</span></div></div>' : '') +
      '<div class="realm-foot">' +
      '<button class="btn ghost" id="realmAgain">再看一眼</button>' +
      '<button class="btn primary" id="realmOut">出景</button>' +
      '</div>');

    U.$('#realmOut').addEventListener('click', function () {
      close();
      State.save(State.lastSlot());
      if (global.Book && Data.page(State.get().pageId)) Book.updateStatus();
    });
    U.$('#realmAgain').addEventListener('click', stepTalk);
  }

  R.enter = function (id) {
    var r = Data.realm(id);
    if (!r) { U.toast('此处无诗境'); return; }
    cur = r; picked = null;
    if (!overlay) overlay = U.$('#realmOverlay');
    overlay.hidden = false;
    overlay.scrollTop = 0;
    Audio.play('enter');
    requestAnimationFrame(function () { overlay.classList.add('in'); });
    stepPick();
  };

  R.init = function () {
    overlay = U.$('#realmOverlay');
  };

  global.Realm = R;
})(window);
