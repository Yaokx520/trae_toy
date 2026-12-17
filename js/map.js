/* map.js — 历史地图集风格舆图与土地公 */
(function (global) {
  'use strict';

  var M = {};
  var W = 1180, H = 720;
  var selected = null;

  var INK = '#241F1A', MUTE = '#7E7160', RED = '#A6382D', PAPER = '#F6EFDF', JADE = '#2F6F63';

  function px(p) { return [Math.round((p.map && p.map.x || .5) * W), Math.round((p.map && p.map.y || .5) * H)]; }
  function placeById(id) { return Data.place(id); }
  function isVisited(id) { return State.get().places.indexOf(id) >= 0; }

  /* 行次：按章回顺序给地点编号 */
  var journeyCache = null;
  function journeyIndex() {
    if (journeyCache) return journeyCache;
    var seen = {};
    journeyCache = {};
    (Data.chapters || []).forEach(function (c) {
      if (c.place && !seen[c.place]) { seen[c.place] = true; journeyCache[c.place] = Object.keys(journeyCache).length + 1; }
    });
    return journeyCache;
  }

  /* ── 地形 ── */
  var RIDGES = [
    [180, 200, 1.2], [230, 232, .9], [286, 268, 1.1], [330, 300, .8],
    [250, 150, .9], [300, 176, .8], [360, 206, 1.0], [404, 232, .85],
    [402, 300, 1.0], [452, 322, 1.25], [500, 316, .9], [556, 330, .85],
    [640, 250, 1.05], [676, 226, .85], [706, 262, 1.0], [742, 206, .9],
    [800, 178, 1.1], [846, 214, .8], [742, 356, .85], [786, 402, 1.0],
    [700, 470, .9], [640, 520, 1.05], [560, 546, .8], [470, 512, .95],
    [404, 476, 1.1], [356, 430, .8], [884, 388, .9], [826, 470, .75],
    [900, 320, .8], [930, 250, .75], [600, 168, .9], [520, 158, .8],
    [220, 330, .85], [280, 386, .8], [760, 620, .8], [860, 560, .85]
  ];
  var RELIEF = [
    [214, 220, 120, 66], [320, 292, 150, 62], [468, 318, 190, 70],
    [668, 236, 150, 68], [790, 184, 130, 56], [760, 400, 120, 56],
    [640, 520, 150, 60], [430, 486, 140, 62], [300, 360, 110, 60],
    [300, 170, 120, 54], [580, 170, 130, 50], [900, 300, 100, 54],
    [820, 560, 110, 50], [250, 440, 110, 52]
  ];
  var DESERT = [[210, 268], [236, 288], [196, 300], [262, 314], [186, 336], [224, 350], [268, 356], [206, 386], [250, 402], [292, 286]];

  function ridgeSvg(x, y, s) {
    return '<path d="M0 0 l' + (9 * s) + ' ' + (-15 * s) + ' l' + (7 * s) + ' ' + (9 * s) +
      ' l' + (6 * s) + ' ' + (-11 * s) + ' l' + (9 * s) + ' ' + (17 * s) + '" fill="none" stroke="#9A8768" stroke-width="' +
      (1.15 * s).toFixed(2) + '" stroke-linejoin="round" stroke-linecap="round" opacity=".6"/>';
  }

  function defsSvg() {
    return '<defs>' +
      '<linearGradient id="landGrad" x1="0" y1="0" x2=".35" y2="1">' +
      '<stop offset="0%" stop-color="#F7F1E1"/><stop offset="55%" stop-color="#F0E7D2"/><stop offset="100%" stop-color="#E7DCC3"/></linearGradient>' +
      '<linearGradient id="seaGrad" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#DCE7E4"/><stop offset="100%" stop-color="#CBDCDE"/></linearGradient>' +
      '<radialGradient id="reliefGrad"><stop offset="0%" stop-color="#B39C77" stop-opacity=".4"/><stop offset="100%" stop-color="#B39C77" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="fogGrad"><stop offset="0%" stop-color="#F7F1E1" stop-opacity=".85"/><stop offset="100%" stop-color="#F7F1E1" stop-opacity="0"/></radialGradient>' +
      '<filter id="soft"><feGaussianBlur stdDeviation="7"/></filter>' +
      '<filter id="paperNoise" x="0" y="0" width="100%" height="100%">' +
      '<feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" stitchTiles="stitch"/>' +
      '<feColorMatrix type="saturate" values="0"/></filter>' +
      '</defs>';
  }

  function terrainSvg() {
    var out = '<rect width="' + W + '" height="' + H + '" fill="url(#landGrad)"/>' +
      '<rect width="' + W + '" height="' + H + '" filter="url(#paperNoise)" opacity=".05"/>';
    RELIEF.forEach(function (r) {
      out += '<ellipse cx="' + r[0] + '" cy="' + r[1] + '" rx="' + r[2] + '" ry="' + r[3] + '" fill="url(#reliefGrad)"/>';
    });
    out += '<g fill="#B09A72" opacity=".38">';
    DESERT.forEach(function (d) { out += '<circle cx="' + d[0] + '" cy="' + d[1] + '" r="1.5"/>'; });
    out += '</g>';
    /* 江南低地淡绿 */
    out += '<ellipse cx="800" cy="470" rx="190" ry="86" fill="#93A87E" opacity=".07"/>' +
      '<ellipse cx="660" cy="530" rx="150" ry="64" fill="#93A87E" opacity=".06"/>';
    /* 海域只在东南一角 */
    out += '<path d="M1120 0 C1096 90 1114 170 1090 250 C1066 330 1092 396 1064 470 C1036 544 964 596 916 664 C894 696 882 710 872 720 L1180 720 L1180 0 Z" fill="url(#seaGrad)" opacity=".92"/>' +
      '<path d="M1120 0 C1096 90 1114 170 1090 250 C1066 330 1092 396 1064 470 C1036 544 964 596 916 664 C894 696 882 710 872 720" fill="none" stroke="#A9C0C4" stroke-width="1.6" opacity=".85"/>';
    /* 湖 */
    out += '<ellipse cx="600" cy="502" rx="34" ry="17" fill="#D8E6E6" opacity=".85"/>' +
      '<ellipse cx="712" cy="486" rx="22" ry="12" fill="#D8E6E6" opacity=".8"/>' +
      '<ellipse cx="886" cy="452" rx="20" ry="11" fill="#D8E6E6" opacity=".8"/>';
    /* 唐疆域淡染 */
    out += '<path d="M120 252 L154 192 L236 166 L304 150 L364 136 L434 142 L522 130 L612 122 L702 114 L790 120 L862 146 ' +
      'L960 158 L1030 190 L1050 246 L1036 300 L1058 350 L1030 404 L1046 452 L1000 500 L940 534 L870 556 ' +
      'L782 578 L702 592 L612 600 L522 588 L442 572 L372 550 L312 524 L270 482 L246 432 L264 382 L238 332 L258 286 L212 270 Z" ' +
      'fill="#C98F84" opacity=".17"/>' +
      '<path d="M120 252 L154 192 L236 166 L304 150 L364 136 L434 142 L522 130 L612 122 L702 114 L790 120 L862 146 ' +
      'L960 158 L1030 190 L1050 246 L1036 300 L1058 350 L1030 404 L1046 452 L1000 500 L940 534 L870 556 ' +
      'L782 578 L702 592 L612 600 L522 588 L442 572 L372 550 L312 524 L270 482 L246 432 L264 382 L238 332 L258 286 L212 270 Z" ' +
      'fill="none" stroke="#B4736A" stroke-width="1.3" stroke-dasharray="9 5" opacity=".55"/>';
    return out;
  }

  function waterSvg() {
    return '<g fill="none" stroke-linecap="round">' +
      '<path d="M312 74 Q372 128 344 190 Q318 246 396 288 Q470 326 532 296 Q586 268 630 286 Q684 308 726 288 Q790 262 900 276 Q960 284 1016 268" stroke="#9FBDC9" stroke-width="4.2" opacity=".8"/>' +
      '<path d="M186 486 Q262 452 336 466 Q408 480 470 470 Q540 458 602 468 Q672 480 736 470 Q806 460 878 478 Q950 496 1030 488" stroke="#9FBDC9" stroke-width="4.6" opacity=".8"/>' +
      '<path d="M556 300 Q540 350 566 396 Q586 436 596 470" stroke="#AFC9D2" stroke-width="2" opacity=".7"/>' +
      '<path d="M470 366 Q500 398 512 448" stroke="#AFC9D2" stroke-width="1.8" opacity=".65"/>' +
      '<path d="M660 468 Q648 492 620 508" stroke="#AFC9D2" stroke-width="1.8" opacity=".65"/>' +
      '<path d="M700 470 Q716 486 736 492" stroke="#AFC9D2" stroke-width="1.6" opacity=".6"/>' +
      '<path d="M430 468 Q418 446 402 436" stroke="#AFC9D2" stroke-width="1.6" opacity=".6"/>' +
      '</g>';
  }

  /* ── 区域注记 ── */
  var REGIONS = [
    ['陇右道', 330, 248], ['关内道', 556, 298], ['河东道', 650, 236], ['河北道', 800, 196],
    ['河南道', 714, 340], ['山南东道', 600, 398], ['剑南道', 424, 436], ['淮南道', 830, 420],
    ['江南东道', 900, 470], ['江南西道', 720, 496], ['岭南道', 760, 572], ['安西都护府', 248, 182]
  ];
  var NEIGHBORS = [['吐蕃', 316, 506], ['回纥', 540, 92], ['南诏', 506, 614], ['渤海', 980, 120], ['新罗', 1032, 312]];
  var SEAS = [['东 海', 1128, 468, -68], ['南 海', 966, 672, 0]];

  function labelSvg() {
    var out = '<g font-family="serif" letter-spacing="2">';
    REGIONS.forEach(function (r) {
      out += '<text x="' + r[1] + '" y="' + r[2] + '" font-size="13" fill="#8A7A66" opacity=".5" text-anchor="middle">' + r[0] + '</text>';
    });
    NEIGHBORS.forEach(function (n) {
      out += '<text x="' + n[1] + '" y="' + n[2] + '" font-size="14" fill="#9A8B76" opacity=".62" text-anchor="middle" letter-spacing="4">' + n[0] + '</text>';
    });
    SEAS.forEach(function (s) {
      out += '<text x="' + s[1] + '" y="' + s[2] + '" font-size="15" fill="#7E9AA4" opacity=".6" text-anchor="middle" letter-spacing="6"' +
        (s[3] ? ' transform="rotate(' + s[3] + ' ' + s[1] + ' ' + s[2] + ')"' : '') + '>' + s[0] + '</text>';
    });
    out += '<text x="700" y="612" font-size="34" fill="#A6382D" opacity=".07" text-anchor="middle" letter-spacing="16">大唐</text>';
    out += '</g>';
    return out;
  }

  function reliefMarksSvg() {
    var out = '<g>';
    RIDGES.forEach(function (r) { out += ridgeSvg(r[0], r[1], r[2]); });
    out += '<g font-family="serif" font-size="11" fill="#7E7160" opacity=".55" style="paint-order:stroke;stroke:#F4EDDC;stroke-width:2.6;stroke-linejoin:round">' +
      '<text x="470" y="300" text-anchor="middle">秦岭</text>' +
      '<text x="686" y="206" text-anchor="middle">太行</text>' +
      '<text x="836" y="296" text-anchor="middle">泰山</text>' +
      '<text x="756" y="446" text-anchor="middle">庐山</text>' +
      '<text x="430" y="456" text-anchor="middle">峨眉</text>' +
      '<text x="300" y="196" text-anchor="middle">葱岭</text>' +
      '</g></g>';
    return out;
  }

  /* ── 驿路 ── */
  function routesSvg() {
    var routes = (Data.geo && Data.geo.routes) || [];
    var out = '<g fill="none">';
    routes.forEach(function (r) {
      var a = placeById(r.from), b = placeById(r.to);
      if (!a || !b) return;
      var p1 = px(a), p2 = px(b);
      var done = isVisited(r.from) && isVisited(r.to);
      var mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2 - 16;
      out += '<path d="M' + p1[0] + ' ' + p1[1] + ' Q' + mx + ' ' + my + ' ' + p2[0] + ' ' + p2[1] + '"' +
        ' stroke="' + (done ? RED : '#B26A5C') + '" stroke-width="' + (done ? 2.2 : 1.2) + '"' +
        ' stroke-dasharray="' + (done ? '0' : '5 6') + '" opacity="' + (done ? .8 : .42) + '" stroke-linecap="round"/>';
    });
    return out + '</g>';
  }

  /* ── 地点 ── */
  var LABELS = {
    suye: [0, -18, 'middle'], jiangyou: [-14, 11, 'end'], jingmen: [-14, 16, 'end'], anlu: [-2, -17, 'middle'],
    luoyang: [0, 21, 'middle'], changan: [-2, -18, 'middle'], liangsong: [14, -12, 'start'], taishan: [15, -10, 'start'],
    yuezhong: [15, 1, 'start'], lushan: [15, 15, 'start'], jiangxia: [15, 5, 'start'], yueyang: [-15, 8, 'end'],
    kuizhou: [-15, -11, 'end'], chengdu: [-15, -11, 'end'], qinzhou: [-15, -11, 'end'], dunhuang: [13, -11, 'start'],
    xiangjiang: [11, 19, 'start'], jinling: [-15, -9, 'end'], yangzhou: [15, -3, 'start'], xuancheng: [14, 16, 'start'],
    dangtu: [-14, 17, 'end'], liangshan: [14, 2, 'start']
  };

  var MAP_LABEL = { jiangyou: '江油' };

  function nodeSvg(p) {
    var pt = px(p);
    var visited = isVisited(p.id);
    var index = journeyIndex()[p.id];
    var sel = selected === p.id;
    var offset = LABELS[p.id] || [11, 4, 'start'];
    var main = journeyIndex()[p.id] ? 8.6 : 4.6;
    var hasRealm = Data.realmsOfPlace(p.id).length > 0;

    return '<g class="map-node" data-place="' + p.id + '" transform="translate(' + pt[0] + ',' + pt[1] + ')" tabindex="0" role="button" aria-label="' + U.esc(p.tang) + '">' +
      (sel ? '<circle class="map-halo" r="15" fill="none" stroke="' + RED + '" stroke-width="1.2" stroke-dasharray="3 4" opacity=".85"/>' : '') +
      '<circle r="17" fill="transparent"/>' +
      (hasRealm ? '<rect x="7" y="-13" width="6" height="6" fill="' + JADE + '" opacity="' + (visited ? .95 : .5) + '"/>' : '') +
      '<circle class="dot" r="' + main + '" fill="' + (visited ? RED : PAPER) + '" stroke="' + (visited ? '#7E2820' : '#B26A5C') + '" stroke-width="1.5"/>' +
      (index ? '<text class="map-station" x="0" y="3.4" font-size="9" text-anchor="middle" fill="' + (visited ? '#F8F1DF' : RED) + '" font-weight="600">' + index + '</text>' : '') +
      '<text x="' + offset[0] + '" y="' + offset[1] + '" font-size="14" text-anchor="' + offset[2] + '" fill="' + (visited ? INK : MUTE) + '"' +
      ' style="paint-order:stroke;stroke:#F6EFDF;stroke-width:3.8px;stroke-linejoin:round">' + U.esc(MAP_LABEL[p.id] || p.tang) + '</text>' +
      '</g>';
  }

  /* ── 边框、图例、罗盘、比例尺 ── */
  function chromeSvg() {
    var legend = '' +
      '<g class="map-legend" transform="translate(28,556)">' +
      '<rect width="196" height="118" fill="#FBF5E6" fill-opacity=".88" stroke="#B9A887" stroke-width=".9" rx="2"/>' +
      '<text x="12" y="21" font-family="serif" font-size="11.5" fill="#5E5346" letter-spacing="3">图 例</text>' +
      '<line x1="12" y1="39" x2="44" y2="39" stroke="' + RED + '" stroke-width="2.1"/>' +
      '<text x="52" y="43" font-family="serif" font-size="11" fill="#5E5346">已行驿路</text>' +
      '<line x1="12" y1="59" x2="44" y2="59" stroke="#B26A5C" stroke-width="1.3" stroke-dasharray="5 6"/>' +
      '<text x="52" y="63" font-family="serif" font-size="11" fill="#5E5346">未行驿路</text>' +
      '<circle cx="28" cy="78" r="6" fill="' + PAPER + '" stroke="#B26A5C" stroke-width="1.4"/>' +
      '<text x="28" y="81" font-family="serif" font-size="8" fill="' + RED + '" text-anchor="middle">1</text>' +
      '<text x="52" y="82" font-family="serif" font-size="11" fill="#5E5346">诗中所至 · 行次</text>' +
      '<rect x="23" y="92" width="7" height="7" fill="' + JADE + '" opacity=".9"/>' +
      '<text x="52" y="100" font-family="serif" font-size="11" fill="#5E5346">青印 · 可入诗境</text>' +
      '</g>';

    var compass = '<g transform="translate(1078,92)">' +
      '<circle r="26" fill="#FBF5E6" fill-opacity=".78" stroke="#B9A887" stroke-width=".9"/>' +
      '<circle r="19" fill="none" stroke="#C9B899" stroke-width=".7" stroke-dasharray="2 3"/>' +
      '<path d="M0 -19 L4.5 3 L0 -1 L-4.5 3 Z" fill="' + RED + '" opacity=".85"/>' +
      '<text y="-24" font-family="serif" font-size="10" fill="#5E5346" text-anchor="middle">北</text>' +
      '</g>';

    var series = '<g transform="translate(940,676)">' +
      '<line x1="0" y1="0" x2="112" y2="0" stroke="#7E7160" stroke-width="1.2"/>' +
      '<line x1="0" y1="-4" x2="0" y2="4" stroke="#7E7160" stroke-width="1.2"/>' +
      '<line x1="56" y1="-3" x2="56" y2="3" stroke="#7E7160" stroke-width="1"/>' +
      '<line x1="112" y1="-4" x2="112" y2="4" stroke="#7E7160" stroke-width="1.2"/>' +
      '<text x="0" y="16" font-family="serif" font-size="10" fill="#7E7160" text-anchor="middle">0</text>' +
      '<text x="112" y="16" font-family="serif" font-size="10" fill="#7E7160" text-anchor="middle">千里</text>' +
      '<text x="56" y="30" font-family="serif" font-size="9" fill="#9A8B76" text-anchor="middle">示意比例</text>' +
      '</g>';

    var title = '<g transform="translate(30,40)">' +
      '<text font-family="serif" font-size="12" fill="#6E6151" letter-spacing="2.5">公元七〇一至七七〇年 · 李杜行迹</text>' +
      '<line x1="0" y1="8" x2="248" y2="8" stroke="#B9A887" stroke-width=".8" opacity=".8"/>' +
      '</g>';

    var frame = '<rect x="8" y="8" width="1164" height="704" fill="none" stroke="#C1B08F" stroke-width="1" opacity=".55"/>' +
      '<rect x="13" y="13" width="1154" height="694" fill="none" stroke="#C1B08F" stroke-width=".6" opacity=".4"/>';

    return frame + title + legend + compass + series;
  }

  function fogSvg() {
    var out = '';
    Data.places.forEach(function (p) {
      if (isVisited(p.id)) return;
      var pt = px(p);
      out += '<circle class="fog-mask" cx="' + pt[0] + '" cy="' + pt[1] + '" r="46" fill="url(#fogGrad)" opacity=".55"/>';
    });
    return out;
  }

  /* ── 土地公面板 ── */
  function godLine(p) {
    var lines = [
      '啪——嚏！这地方的风，还是这个味儿。',
      '嚏！莫催莫催，罗盘还没稳住。',
      '嚏——好，好，到了。你脚下这块土，唐时叫' + p.tang + '。'
    ];
    return lines[(p.tang.length + p.tang.charCodeAt(0)) % lines.length];
  }

  function renderSide(p) {
    var side = U.$('#mapSide');
    if (!p) {
      side.innerHTML = '<h3>土地公 · 阿土</h3>' +
        '<p class="ms-sub">拄杖，背罗盘，爱喝一口，怕李白劝酒。</p>' +
        '<p>「啪——嚏！」白胡子老头从土里冒出来，先是一张舆图拍在你面前，' +
        '「图上红线是你走过的。雾里的地方，得自己走过去，别拿眼珠子走。」</p>' +
        '<p class="hint">已行 ' + State.get().places.length + ' / ' + Data.places.length + ' 处。点击图上的地名，老朽给你讲古今。</p>' +
        '<div class="ms-actions">' +
        '  <button class="btn ghost small" id="sideGame">舆图考校</button>' +
        '  <button class="btn ghost small" id="sideTalk">唠两句</button>' +
        '</div>';
      var g = U.$('#sideGame');
      if (g) g.addEventListener('click', function () { global.Games.pick(); });
      var tk = U.$('#sideTalk');
      if (tk) tk.addEventListener('click', function () {
        if (!global.Dialogue || !global.Dialogue.playRandom({})) U.toast('风里没人应声');
      });
      return;
    }
    var visited = isVisited(p.id);
    var realms = Data.realmsOfPlace(p.id);
    var sqs = Data.sidequestsOfPlace(p.id);
    var html = '' +
      '<h3>' + U.esc(p.tang) + ' <span style="font-size:13px;color:var(--ink-3)">今 ' + U.esc(p.modern) + '</span></h3>' +
      '<p class="ms-sub">' + U.esc([p.dao, p.zhou, p.role].filter(Boolean).join(' · ')) + '</p>' +
      '<p style="font-family:var(--font-kai)">「' + U.esc(godLine(p)) + '」</p>' +
      '<dl>' +
      '  <dt>山川</dt><dd>' + U.esc((p.mountains || []).join('、') || '—') + '</dd>' +
      '  <dt>驿路</dt><dd>' + U.esc((p.routes || []).join('、') || '—') + '</dd>' +
      '  <dt>物产</dt><dd>' + U.esc((p.products || []).join('、') || '—') + '</dd>' +
      '  <dt>关隘</dt><dd>' + U.esc(p.pass || '—') + '</dd>' +
      '  <dt>相关诗</dt><dd>' + U.esc(p.poem || '—') + '</dd>' +
      '</dl>' +
      '<div class="ms-actions">' +
      (realms.length ? realms.map(function (r) {
        return '<button class="btn small" data-realm="' + r.id + '">' +
          (r.entry || '驻足') + ' · ' + U.esc(r.name) + '</button>';
      }).join('') : '') +
      (sqs.length ? sqs.map(function (s) {
        return '<button class="btn ghost small" data-sq="' + s.id + '">支线 · ' + U.esc(s.name) + '</button>';
      }).join('') : '') +
      '<button class="btn ghost small" data-go="' + p.id + '">走到这里</button>' +
      '<button class="btn ghost small" data-games="1">考校舆图</button>' +
      '<button class="btn ghost small" data-talk="' + p.id + '">唠两句</button>' +
      '</div>' +
      '<div class="ms-stories">' +
      ((p.stories || []).slice(0, 3).map(function (s) {
        return '<div class="ms-story"><b>' + U.esc(s.title) + '</b>' +
          '<p>' + U.esc(s.text.length > 150 ? s.text.slice(0, 150) + '…' : s.text) + '</p>' +
          '<button class="linkish" data-story="' + U.esc(s.title) + '">读全</button></div>';
      }).join('') || '') +
      '</div>';
    side.innerHTML = html;

    U.$$('#mapSide [data-realm]').forEach(function (b) {
      b.addEventListener('click', function () { global.Realm.enter(b.dataset.realm); });
    });
    U.$$('#mapSide [data-sq]').forEach(function (b) {
      b.addEventListener('click', function () { global.Tools.openSidequest(b.dataset.sq); });
    });
    U.$$('#mapSide [data-games]').forEach(function (b) {
      b.addEventListener('click', function () { global.Games.pick(); });
    });
    U.$$('#mapSide [data-talk]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!global.Dialogue || !global.Dialogue.playRandom({ place: b.dataset.talk })) U.toast('此处无人说话');
      });
    });
    U.$$('#mapSide [data-go]').forEach(function (b) {
      b.addEventListener('click', function () { jumpToPlace(b.dataset.go); });
    });
    U.$$('#mapSide [data-story]').forEach(function (b) {
      b.addEventListener('click', function () {
        var s = (p.stories || []).filter(function (x) { return x.title === b.dataset.story; })[0];
        if (!s) return;
        U.modal({
          title: s.title,
          body: '<p>' + U.esc(s.text) + '</p>' +
            '<p class="hint">' + U.esc(p.tang + ' · ' + p.modern) + '</p>',
          actions: [{ text: '合卷', kind: 'primary' }]
        });
      });
    });
  }

  /* 走到该地：跳到该地所属的第一章 */
  function jumpToPlace(placeId) {
    var ch = Data.chapters.filter(function (c) { return c.place === placeId; })[0];
    if (!ch) {
      U.toast('这条路上还没有写下的章回');
      return;
    }
    global.App.toGame(ch.id);
  }

  /* ── 渲染 ── */
  M.render = function () {
    var box = U.$('#mapSvgBox');
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="盛唐行迹图">' +
      defsSvg() + terrainSvg() + waterSvg() + labelSvg() + reliefMarksSvg() +
      fogSvg() + routesSvg() +
      Data.places.map(nodeSvg).join('') +
      chromeSvg() +
      '</svg>';
    box.innerHTML = svg;
    U.$$('.map-node', box).forEach(function (g) {
      function pick() {
        selected = g.dataset.place;
        Audio.play('click');
        M.render();
      }
      g.addEventListener('click', pick);
      g.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
      });
    });
    renderSide(selected ? Data.place(selected) : null);
  };

  M.show = function () {
    M.render();
    global.App.screen('map');
  };

  M.init = function () {
    U.$('#mapBackBtn').addEventListener('click', function () {
      if (State.get().pageId) global.App.screen('game');
      else global.App.toToc();
    });
    U.$('#mapGameBtn').addEventListener('click', function () { global.Games.pick(); });
  };

  global.MapView = M;
})(window);
