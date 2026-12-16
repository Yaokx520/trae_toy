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

  var API = {
    get enabled() { return enabled; },
    setEnabled: function (v) { enabled = !!v; if (!enabled) API.ambient(false); },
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
