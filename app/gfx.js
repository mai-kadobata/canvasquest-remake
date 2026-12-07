// =====================================================================
// キャンバスクエスト リメイク版 グラフィック（2026/12）
//
// index.html（ver3.2 のロジック）の「描く関数」だけを置き換える。
// ゲームの数値・進行・当たり判定には一切さわらない。
// このファイルを読み込まなければ ver3.2 の絵のまま動く。
//
// 置き換える関数: box / statusBox / person / shadow / tile16 / drawTile（外側に足すだけ）
//                 drawBattleBg / drawTitleBg / pix（せんとうの おおきい てき だけ）
// 読むだけのグローバル: g, frame, MAPS, area, px, py, hp, mhp, mp, lv, gold, pname,
//                       dispHp, battleBg, isNight
// =====================================================================
(function () {
  "use strict";

  // ---------------- 色と乱数の道具 ----------------
  function rgbOf(c) {
    if (c.charAt(0) != "#") return [128, 128, 128];
    if (c.length == 4) return [parseInt(c.charAt(1), 16) * 17, parseInt(c.charAt(2), 16) * 17, parseInt(c.charAt(3), 16) * 17];
    return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)];
  }
  var mixCache = {};
  function mix(a, b, t) {   // a と b を t（0〜1）で混ぜる
    var k = a + b + t;
    if (mixCache[k]) return mixCache[k];
    var A = rgbOf(a), B = rgbOf(b);
    var o = "rgb(" + Math.round(A[0] + (B[0] - A[0]) * t) + "," + Math.round(A[1] + (B[1] - A[1]) * t) + "," + Math.round(A[2] + (B[2] - A[2]) * t) + ")";
    mixCache[k] = o;
    return o;
  }
  function dark(c, t) { return mix(c, "#000000", t); }
  function lite(c, t) { return mix(c, "#ffffff", t); }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {   // xorshift。同じ seed なら同じ絵になる
    var s = (seed >>> 0) || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function R(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(x, y, w, h); }
  function circ(c, col, x, y, r) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  function ell(c, col, x, y, rx, ry) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); }
  function poly(c, col, pts) { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); }
  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  // 2×2 ドットで ざらつきを つける（じめん用）
  function grain(c, base, amt, rnd, x0, y0, w, h) {
    R(c, base, x0, y0, w, h);
    for (var y = y0; y < y0 + h; y += 2) for (var x = x0; x < x0 + w; x += 2) {
      var v = rnd();
      if (v < 0.22) R(c, dark(base, amt), x, y, 2, 2);
      else if (v > 0.8) R(c, lite(base, amt * 0.8), x, y, 2, 2);
    }
  }

  // ---------------- パレット ----------------
  var C = {
    grass: "#5aa84a", grassD: "#3f8a3a", blade: "#2f6e2e", grassL: "#86c95e",
    sand: "#e6d197", water: "#2f68c0", waterL: "#79b6f0", foam: "#eaf6ff",
    leaf: "#2f7a36", leafD: "#1c4f27", leafL: "#58a744", trunk: "#6b4423",
    rock: "#9c7a50", rockD: "#5e472e", rockL: "#c4a272", snow: "#f4f6fa",
    dirt: "#cfa56c", cobble: "#cbbd9f", brick: "#a5574a", mortar: "#6e372e",
    wood: "#b47c48", woodD: "#7a4f2a", woodL: "#d29a62", gold: "#f2c13a",
    stone: "#8f93a6", stoneD: "#5b5f74", stoneL: "#b9bdcc",
    caveW: "#6b4c34", caveF: "#33261f", shrW: "#646b88", shrF: "#373c56", towW: "#7d7698", towF: "#23213a",
    roofR: "#c0453a", roofB: "#3d63b0", wall: "#efe6cf", ink: "#1a1420"
  };

  // ---------------- じめん ----------------
  function pGrass(c, r) {
    grain(c, C.grass, 0.1, r, 0, 0, 32, 32);
    for (var i = 0; i < 7; i++) {   // くさの は
      var x = Math.floor(r() * 30), y = Math.floor(r() * 28) + 2;
      R(c, C.blade, x, y, 1, 3); R(c, C.blade, x + 2, y + 1, 1, 2); R(c, C.grassL, x + 1, y, 1, 1);
    }
    if (r() < 0.35) { var fx = 4 + Math.floor(r() * 24), fy = 4 + Math.floor(r() * 24); R(c, r() < 0.5 ? "#fff6c8" : "#ffd0e8", fx, fy, 2, 2); R(c, C.gold, fx, fy, 1, 1); }
  }
  function pSand(c, r) {
    grain(c, C.sand, 0.07, r, 0, 0, 32, 32);
    c.strokeStyle = dark(C.sand, 0.12); c.lineWidth = 1;
    for (var i = 0; i < 2; i++) { var y = 8 + i * 14 + Math.floor(r() * 4); c.beginPath(); c.moveTo(2, y + 0.5); c.quadraticCurveTo(16, y - 3, 30, y + 0.5); c.stroke(); }
    for (var k = 0; k < 4; k++) R(c, dark(C.sand, 0.25), Math.floor(r() * 31), Math.floor(r() * 31), 1, 1);
  }
  function pWater(c, r, ph) {
    var gr = c.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, lite(C.water, 0.06)); gr.addColorStop(1, dark(C.water, 0.1));
    c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
    var rr = rng(77);
    for (var i = 0; i < 5; i++) {
      var x = Math.floor(rr() * 26) + (ph ? 3 : 0), y = 3 + i * 6 + Math.floor(rr() * 2);
      R(c, mix(C.water, C.waterL, 0.55), (x % 28), y, 6, 1); R(c, C.waterL, (x % 28) + 1, y - 1, 3, 1);
    }
    if (ph) R(c, "#ffffff", 6 + Math.floor(rr() * 20), 6 + Math.floor(rr() * 20), 1, 1);
  }
  function pDirt(c, r) {
    grain(c, C.dirt, 0.08, r, 0, 0, 32, 32);
    for (var i = 0; i < 4; i++) { var x = Math.floor(r() * 29), y = Math.floor(r() * 29); R(c, dark(C.dirt, 0.28), x, y + 1, 3, 1); R(c, lite(C.dirt, 0.3), x, y, 2, 1); }
  }
  function pCobble(c, r) {
    R(c, dark(C.cobble, 0.35), 0, 0, 32, 32);
    for (var row = 0; row < 4; row++) for (var col = -1; col < 4; col++) {
      var x = col * 8 + (row & 1 ? 4 : 0), y = row * 8;
      var base = mix(C.cobble, r() < 0.5 ? "#e3d8c0" : "#b3a588", r() * 0.6);
      c.fillStyle = base; rrect(c, x + 0.5, y + 0.5, 7, 7, 2); c.fill();
      R(c, lite(C.cobble, 0.35), x + 2, y + 1, 3, 1); R(c, dark(C.cobble, 0.2), x + 2, y + 6, 4, 1);
    }
  }
  function pBrick(c, r, base, mort) {
    R(c, mort, 0, 0, 32, 32);
    for (var row = 0; row < 5; row++) for (var col = -1; col < 3; col++) {
      var x = col * 12 + (row & 1 ? 6 : 0), y = row * 7;
      var b = mix(base, r() < 0.5 ? "#000000" : "#ffffff", r() * 0.12);
      R(c, b, x + 1, y + 1, 11, 6); R(c, lite(base, 0.22), x + 1, y + 1, 11, 1); R(c, dark(base, 0.18), x + 1, y + 6, 11, 1);
    }
  }
  function pPlanks(c, r) {   // いえの ゆか
    for (var row = 0; row < 4; row++) {
      var y = row * 8, b = mix(C.wood, C.woodL, r() * 0.4);
      R(c, b, 0, y, 32, 8); R(c, lite(b, 0.18), 0, y, 32, 1); R(c, C.woodD, 0, y + 7, 32, 1);
      var cut = (row * 11 + 5) % 28 + 2; R(c, C.woodD, cut, y, 1, 7);
      for (var k = 0; k < 3; k++) R(c, dark(b, 0.12), Math.floor(r() * 30), y + 2 + Math.floor(r() * 4), 4, 1);
    }
  }
  function pFloorTiles(c, r, base, line) {   // ほこら・とう の ゆか
    R(c, base, 0, 0, 32, 32);
    for (var j = 0; j < 2; j++) for (var i = 0; i < 2; i++) {
      var b = mix(base, "#ffffff", 0.04 + r() * 0.06);
      R(c, b, i * 16 + 1, j * 16 + 1, 14, 14); R(c, lite(b, 0.12), i * 16 + 1, j * 16 + 1, 14, 1); R(c, line, i * 16 + 1, j * 16 + 14, 14, 1);
    }
    if (r() < 0.4) R(c, dark(base, 0.3), 4 + Math.floor(r() * 20), 4 + Math.floor(r() * 20), 3, 1);
  }
  function pCaveFloor(c, r) {
    grain(c, C.caveF, 0.15, r, 0, 0, 32, 32);
    for (var i = 0; i < 3; i++) { var x = Math.floor(r() * 28), y = Math.floor(r() * 28); ell(c, dark(C.caveF, 0.4), x + 2, y + 2.5, 2.5, 1.5); ell(c, lite(C.caveF, 0.25), x + 2, y + 1.5, 2, 1.2); }
  }

  // ---------------- かべ ----------------
  function pRocks(c, r, base) {   // どうくつの いわかべ
    R(c, dark(base, 0.45), 0, 0, 32, 32);
    var spots = [[8, 8, 8], [24, 7, 7], [16, 20, 9], [5, 26, 6], [28, 26, 6]];
    for (var i = 0; i < spots.length; i++) {
      var s = spots[i], rr = s[2] + r() * 1.5;
      circ(c, dark(base, 0.15), s[0] + 1, s[1] + 1, rr);
      circ(c, base, s[0], s[1], rr - 1);
      circ(c, lite(base, 0.18), s[0] - rr * 0.3, s[1] - rr * 0.35, rr * 0.45);
    }
  }
  function pStoneBlocks(c, r, base) {
    R(c, dark(base, 0.4), 0, 0, 32, 32);
    for (var row = 0; row < 3; row++) for (var col = -1; col < 3; col++) {
      var x = col * 16 + (row & 1 ? 8 : 0), y = row * 11;
      var b = mix(base, "#ffffff", r() * 0.1);
      R(c, b, x + 1, y + 1, 15, 10); R(c, lite(b, 0.2), x + 1, y + 1, 15, 1); R(c, lite(b, 0.1), x + 1, y + 1, 1, 10); R(c, dark(b, 0.2), x + 1, y + 10, 15, 1);
    }
  }

  // ---------------- もの ----------------
  function tree(c, cx, cy, s) {   // まるい き。s は おおきさ
    ell(c, "rgba(0,0,0,0.22)", cx + 1, cy + 13 * s, 9 * s, 3 * s);
    R(c, dark(C.trunk, 0.25), cx - 2 * s, cy + 6 * s, 5 * s, 8 * s); R(c, C.trunk, cx - 2 * s, cy + 6 * s, 3 * s, 8 * s);
    circ(c, C.leafD, cx, cy, 12 * s);
    circ(c, C.leaf, cx - 1 * s, cy - 1 * s, 10.5 * s);
    circ(c, C.leafL, cx - 4 * s, cy - 4 * s, 5 * s);
    circ(c, lite(C.leafL, 0.25), cx - 5 * s, cy - 6 * s, 2 * s);
    circ(c, dark(C.leaf, 0.1), cx + 4 * s, cy + 3 * s, 3 * s);
  }
  function mountain(c, cave) {
    poly(c, "rgba(0,0,0,0.2)", [2, 30, 30, 30, 28, 27, 4, 27]);
    poly(c, C.ink, [16, 1, 31, 30, 1, 30]);
    poly(c, C.rockL, [16, 3, 17, 29, 3, 29]);
    poly(c, C.rockD, [16, 3, 29, 29, 17, 29]);
    poly(c, C.rock, [16, 3, 12, 29, 3, 29]);
    c.strokeStyle = dark(C.rock, 0.3); c.lineWidth = 1;
    c.beginPath(); c.moveTo(9, 20.5); c.lineTo(13, 18.5); c.moveTo(20, 16.5); c.lineTo(24, 22.5); c.stroke();
    poly(c, C.snow, [16, 3, 20.5, 11, 18, 10, 16, 12, 13.5, 10, 11.5, 11]);
    R(c, "#ffffff", 15, 5, 1, 3);
    if (cave) {
      ell(c, C.rockD, 16, 27, 7.5, 8); ell(c, "#0b0806", 16, 28, 6, 7); R(c, C.rockD, 8, 30, 16, 2);
      R(c, C.grass, 0, 30, 32, 2);
    }
  }
  function house(c, x, y, w, roof) {
    poly(c, C.ink, [x - 1, y + 7, x + w / 2, y - 1, x + w + 1, y + 7]);
    R(c, C.ink, x, y + 6, w, 9);
    R(c, C.wall, x + 1, y + 7, w - 2, 7); R(c, dark(C.wall, 0.15), x + w - 3, y + 7, 2, 7);
    poly(c, roof, [x, y + 7, x + w / 2, y, x + w, y + 7]);
    poly(c, lite(roof, 0.25), [x + 1, y + 7, x + w / 2, y + 1, x + w / 2, y + 7]);
    R(c, C.woodD, x + w / 2 - 1.5, y + 10, 3, 4);
    R(c, "#8fd0ff", x + 2, y + 9, 2, 2);
  }
  function stairs(c, up, floor) {
    R(c, dark(floor, 0.3), 2, 2, 28, 28);
    for (var s = 0; s < 5; s++) {

      var col = up ? mix(C.stoneL, dark(floor, 0.2), s * 0.15) : mix(C.stone, "#000000", s * 0.2);
      var y = up ? 4 + s * 5 : 4 + s * 5, inset = up ? s : s * 1.5;
      R(c, col, 3 + inset, y, 26 - inset * 2, 4); R(c, lite(col, up ? 0.3 : 0.1), 3 + inset, y, 26 - inset * 2, 1);
    }
    c.strokeStyle = C.ink; c.lineWidth = 2; c.strokeRect(2, 2, 28, 28);
  }
  function exitTile(c, floor) {
    var gr = c.createRadialGradient(16, 16, 2, 16, 16, 15);
    gr.addColorStop(0, "#f4ffe8"); gr.addColorStop(0.45, "#8fe07a"); gr.addColorStop(1, dark(floor, 0.1));
    c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
    c.strokeStyle = "#d8ffc8"; c.lineWidth = 1; c.beginPath(); c.arc(16, 16, 11.5, 0, Math.PI * 2); c.stroke();
  }
  function pool(c, edge) {
    c.fillStyle = edge; rrect(c, 2, 2, 28, 28, 6); c.fill();
    var gr = c.createLinearGradient(0, 4, 0, 28); gr.addColorStop(0, C.waterL); gr.addColorStop(1, C.water);
    c.fillStyle = gr; rrect(c, 5, 5, 22, 22, 5); c.fill();
    R(c, "#ffffff", 9, 10, 5, 1); R(c, lite(C.waterL, 0.4), 16, 18, 6, 1);
  }
  function sign(c, icon) {
    R(c, dark(C.trunk, 0.2), 14, 18, 4, 14);
    c.fillStyle = C.ink; rrect(c, 2, 2, 28, 19, 3); c.fill();
    c.fillStyle = C.woodL; rrect(c, 3, 3, 26, 17, 2); c.fill();
    R(c, lite(C.woodL, 0.3), 4, 4, 24, 1); R(c, C.wood, 4, 18, 24, 1);
    // I＝やどや、W＝ぶきや・ぼうぐや、G＝どうぐや（マップで みせの まえに ある かんばん）
    if (icon == "I") {   // やどや：ベッド
      R(c, "#6b3f1f", 6, 6, 3, 12); R(c, "#8a5a32", 6, 6, 3, 1);          // あたまの いた
      R(c, "#6b3f1f", 23, 11, 3, 7);                                      // あしの いた
      R(c, "#f4f1e8", 9, 11, 14, 4); R(c, "#d8d2c2", 9, 14, 14, 1);      // しきぶとん
      c.fillStyle = "#ffffff"; rrect(c, 9.5, 8.5, 5, 3, 1); c.fill();    // まくら
      R(c, "#3d63b0", 14, 10, 9, 4); R(c, "#5a82cc", 14, 10, 9, 1); R(c, "#2c4a8a", 14, 13, 9, 1);   // かけぶとん
      R(c, "#4a2a12", 7, 17, 2, 2); R(c, "#4a2a12", 23, 17, 2, 2);       // あし
    } else if (icon == "W") {   // ぶき：けん
      poly(c, "#e6edf5", [16, 4, 18, 6, 18, 13, 14, 13, 14, 6]); R(c, "#9aa6b5", 17, 6, 1, 7);
      R(c, C.gold, 11, 13, 10, 2); R(c, "#7a4a22", 15, 15, 2, 3); R(c, C.gold, 14.5, 18, 3, 1);
    } else {   // どうぐ：どうぐの はいった ふくろ
      var bagD = "#5a3a1c", bag = "#b98a52", bagL = "#d9b07a";
      ell(c, bagD, 16, 14.5, 8, 5.5);                                     // ふくろの からだ（りんかく）
      ell(c, bag, 16, 14.5, 7, 4.5);
      ell(c, bagL, 14, 13, 3, 2);                                         // ひかり
      R(c, dark(bag, 0.2), 18, 16, 3, 2);                                 // かげ
      poly(c, bagD, [12, 4, 20, 4, 18.5, 10, 13.5, 10]);                  // くちの ところ（りんかく）
      poly(c, bag, [13, 5, 19, 5, 17.5, 9.5, 14.5, 9.5]);
      R(c, bagL, 14, 5, 2, 1);
      R(c, "#c0392b", 13, 8, 6, 2); R(c, "#e05a48", 13, 8, 6, 1);         // くちを しばる ひも
      R(c, "#c0392b", 18, 10, 1, 3);                                      // ひもの さき
      R(c, C.gold, 15, 14, 2, 2); R(c, "#fff3b0", 15, 14, 1, 1);          // ふくろの かざり
    }
  }

  // ---------------- タイル（kind と key ごと） ----------------
  // tile16 に くる key は drawTile が きめる（w0/w1・Q0/Q1 や ゆかの "." など）
  var P = {};
  P.field = {
    ".": pGrass, "s": pSand,
    "w0": function (c, r) { pWater(c, r, 0); }, "w1": function (c, r) { pWater(c, r, 1); },
    "f": function (c, r) { pGrass(c, r); tree(c, 16, 12, 1); },
    "m": function (c, r) { pGrass(c, r); mountain(c, false); },
    "K": function (c, r) { pGrass(c, r); mountain(c, true); },
    "b": function (c, r) {
      pWater(c, r, 0);
      R(c, C.ink, 0, 3, 32, 26); R(c, C.woodD, 0, 4, 32, 24);
      for (var i = 0; i < 32; i += 5) { R(c, mix(C.wood, C.woodL, (i * 7 % 10) / 20), i, 6, 4, 20); R(c, C.woodL, i, 6, 4, 1); }
      R(c, dark(C.woodD, 0.2), 0, 4, 32, 2); R(c, dark(C.woodD, 0.2), 0, 26, 32, 2);
      for (var p2 = 2; p2 < 32; p2 += 10) { R(c, C.woodD, p2, 2, 3, 4); R(c, C.woodD, p2, 26, 3, 4); }
    },
    "A": townIcon, "B": townIcon, "C": townIcon, "P": townIcon,
    "S": function (c, r) {   // ほこら
      pGrass(c, r);
      R(c, C.stoneD, 3, 26, 26, 4); R(c, C.stone, 4, 25, 24, 2);
      R(c, C.ink, 5, 11, 22, 15); R(c, C.stoneL, 6, 12, 20, 13); R(c, C.stone, 20, 12, 6, 13);
      poly(c, C.ink, [2, 12, 16, 3, 30, 12]); poly(c, C.stoneD, [4, 11, 16, 5, 28, 11]);
      R(c, "#14101c", 13, 17, 6, 8); circ(c, C.gold, 16, 4, 2); R(c, "#fff3b0", 15, 3, 1, 1);
    },
    "X": function (c, r) {   // いわの すきま
      grain(c, C.rock, 0.12, r, 0, 0, 32, 32);
      for (var i = 0; i < 4; i++) R(c, dark(C.rock, 0.3), 0, 6 + i * 8, 32, 1);
      c.fillStyle = "#120c08"; rrect(c, 9, 10, 14, 24, 5); c.fill(); R(c, dark(C.rock, 0.45), 8, 10, 1, 22); R(c, lite(C.rock, 0.2), 23, 11, 1, 21);
    },
    "R": function (c, r) {   // きょうかい
      pGrass(c, r);
      R(c, C.ink, 4, 9, 24, 22); R(c, "#d7dbe6", 5, 10, 22, 20); R(c, "#aab0c2", 21, 10, 6, 20);
      poly(c, C.ink, [3, 10, 16, 2, 29, 10]); poly(c, "#6a7090", [5, 9, 16, 4, 27, 9]);
      R(c, C.gold, 15, 0, 2, 5); R(c, C.gold, 13, 1, 6, 1);
      c.fillStyle = "#1a1424"; rrect(c, 12, 19, 8, 11, 3); c.fill();
      R(c, "#8fd0ff", 7, 13, 3, 4); R(c, "#8fd0ff", 22, 13, 3, 4);
    },
    "T": function (c, r) {   // とう
      pGrass(c, r);
      ell(c, "rgba(0,0,0,0.25)", 17, 30, 10, 2);
      R(c, C.ink, 8, 3, 16, 28); R(c, "#9a98aa", 9, 4, 14, 27); R(c, "#bebccc", 9, 4, 4, 27); R(c, "#6c6a80", 19, 4, 4, 27);
      for (var i = 0; i < 4; i++) R(c, C.ink, 8 + i * 4, 1, 3, 3);
      R(c, "#1a1424", 15, 10, 2, 4); R(c, "#1a1424", 15, 17, 2, 4);
      c.fillStyle = "#1a1424"; rrect(c, 13, 24, 6, 7, 2); c.fill();
    },
    "F": function (c, r) {   // いずみ
      pGrass(c, r);
      ell(c, C.ink, 16, 24, 14, 7); ell(c, C.stone, 16, 23, 13, 6); ell(c, C.water, 16, 23, 10.5, 4); ell(c, C.waterL, 14, 22, 6, 2);
      R(c, C.stoneD, 14, 9, 4, 14); R(c, C.stoneL, 14, 9, 1, 14);
      ell(c, C.waterL, 16, 7, 5, 3); R(c, "#ffffff", 15, 3, 2, 3); R(c, "#ffffff", 11, 9, 1, 2); R(c, "#ffffff", 20, 10, 1, 2);
    }
  };
  function townIcon(c, r) {
    pGrass(c, r);
    R(c, C.stoneD, 1, 24, 30, 5); R(c, C.stone, 1, 24, 30, 2);   // へい
    house(c, 2, 4, 14, C.roofR);
    house(c, 15, 12, 15, C.roofB);
    R(c, C.trunk, 26, 3, 1, 9); poly(c, C.gold, [27, 3, 31, 5, 27, 7]);   // はた
  }
  P.town = {
    ".": pDirt, "r": pCobble,
    "#": function (c, r) { pBrick(c, r, C.brick, C.mortar); },
    "_": pPlanks,
    "c": function (c, r) {   // カウンター
      pPlanks(c, r);
      R(c, C.ink, 0, 3, 32, 26); R(c, C.woodL, 0, 4, 32, 7); R(c, lite(C.woodL, 0.3), 0, 4, 32, 1);
      R(c, C.woodD, 0, 11, 32, 17); for (var i = 3; i < 32; i += 8) R(c, dark(C.woodD, 0.25), i, 13, 1, 13);
    },
    "d": function (c, r) {   // とびら
      pBrick(c, r, C.brick, C.mortar);
      c.fillStyle = C.ink; rrect(c, 6, 3, 20, 31, 8); c.fill();
      c.fillStyle = "#5a3418"; rrect(c, 8, 5, 16, 29, 6); c.fill();
      for (var i = 11; i < 24; i += 4) R(c, "#4a2a12", i, 7, 1, 25);
      R(c, lite("#5a3418", 0.2), 9, 8, 1, 22); circ(c, C.gold, 21, 20, 1.5);
    },
    "w0": P.field.w0, "w1": P.field.w1, "=": P.field.b,
    "h": function (c, r) {   // いけがき
      pGrass(c, r);
      c.fillStyle = C.leafD; rrect(c, 1, 3, 30, 28, 8); c.fill();
      c.fillStyle = C.leaf; rrect(c, 2, 3, 28, 25, 7); c.fill();
      for (var i = 0; i < 7; i++) circ(c, C.leafL, 5 + r() * 22, 6 + r() * 16, 2 + r() * 2);
      for (var k = 0; k < 4; k++) R(c, lite(C.leafL, 0.35), 4 + Math.floor(r() * 24), 5 + Math.floor(r() * 16), 1, 1);
    },
    "o": function (c, r) {   // いど
      pDirt(c, r);
      ell(c, "rgba(0,0,0,0.25)", 16, 29, 13, 3);
      R(c, C.woodD, 5, 3, 3, 18); R(c, C.woodD, 24, 3, 3, 18); poly(c, C.roofR, [2, 6, 16, 0, 30, 6, 30, 8, 2, 8]);
      ell(c, C.ink, 16, 21, 13, 8); ell(c, C.stone, 16, 20, 12, 7); ell(c, C.stoneL, 16, 18, 12, 5);
      ell(c, "#14223c", 16, 18, 8.5, 3); R(c, "#9a8060", 15, 6, 2, 10);
      R(c, C.stoneD, 4, 23, 24, 1);
    },
    "k": function (c, r) {   // はこ
      pDirt(c, r);
      ell(c, "rgba(0,0,0,0.25)", 17, 29, 12, 3);
      R(c, C.ink, 4, 6, 24, 23); R(c, C.wood, 5, 7, 22, 21); R(c, C.woodL, 5, 7, 22, 2);
      c.strokeStyle = C.woodD; c.lineWidth = 2; c.beginPath(); c.moveTo(6, 9); c.lineTo(26, 27); c.moveTo(26, 9); c.lineTo(6, 27); c.stroke();
      c.strokeStyle = C.ink; c.lineWidth = 1; c.strokeRect(7.5, 9.5, 17, 17);
    },
    "t": function (c, r) { pGrass(c, r); tree(c, 16, 12, 1); },
    "f": function (c, r) {   // はなばたけ
      pGrass(c, r);
      var cols = ["#ff7fb0", "#fff07a", "#ffffff", "#ffb050"];
      for (var i = 0; i < 9; i++) {
        var x = 2 + Math.floor(r() * 26), y = 2 + Math.floor(r() * 26), cc = cols[Math.floor(r() * 4)];
        R(c, C.blade, x + 1, y + 3, 1, 2); R(c, cc, x, y + 1, 3, 1); R(c, cc, x + 1, y, 1, 3); R(c, C.gold, x + 1, y + 1, 1, 1);
      }
    },
    "I": function (c, r) { pDirt(c, r); sign(c, "I"); },
    "W": function (c, r) { pDirt(c, r); sign(c, "W"); },
    "G": function (c, r) { pDirt(c, r); sign(c, "G"); },
    "Q0": function (c, r) { marble(c, r, 0); }, "Q1": function (c, r) { marble(c, r, 1); }
  };
  function marble(c, r, ph) {   // しんでんの ゆか
    var base = ph ? "#e6e4f2" : "#dcdaea";
    R(c, "#9c9ab4", 0, 0, 32, 32); R(c, base, 1, 1, 30, 30);
    c.strokeStyle = "rgba(150,145,180,0.5)"; c.lineWidth = 1; c.beginPath(); c.moveTo(3, 6); c.quadraticCurveTo(12, 12, 9, 26); c.moveTo(22, 3); c.quadraticCurveTo(26, 14, 29, 18); c.stroke();
    poly(c, C.gold, [16, 9, 23, 16, 16, 23, 9, 16]); poly(c, ph ? "#fff1a8" : "#f8dc6a", [16, 11, 21, 16, 16, 21, 11, 16]);
    R(c, "#ffffff", 15, 12, 1, 2);
  }
  function deepKind(floorFn, wallFn, floorCol, extra) {
    var o = {
      ".": floorFn, "#": wallFn,
      "E": function (c, r) { floorFn(c, r); exitTile(c, floorCol); },
      "U": function (c, r) { floorFn(c, r); stairs(c, true, floorCol); },
      "D": function (c, r) { floorFn(c, r); stairs(c, false, floorCol); }
    };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  P.cave = deepKind(pCaveFloor, function (c, r) { pRocks(c, r, C.caveW); }, C.caveF, {});
  P.shrine = deepKind(function (c, r) { pFloorTiles(c, r, C.shrF, dark(C.shrF, 0.35)); }, function (c, r) { pStoneBlocks(c, r, C.shrW); }, C.shrF,
    { "i": function (c, r) { pFloorTiles(c, r, C.shrF, dark(C.shrF, 0.35)); pool(c, C.stoneD); } });
  P.tower = deepKind(function (c, r) { pFloorTiles(c, r, C.towF, dark(C.towF, 0.4)); }, function (c, r) { pBrick(c, r, C.towW, dark(C.towW, 0.5)); }, C.towF,
    { "i": function (c, r) { pFloorTiles(c, r, C.towF, dark(C.towF, 0.4)); pool(c, dark(C.towW, 0.2)); } });

  // ---------------- tile16 / drawTile の 置き換え ----------------
  var oldTile16 = window.tile16, oldDrawTile = window.drawTile;
  var VARIANTS = 4, cache = {}, curVar = 0;
  var SOLO = { f: 1, m: 1, K: 1, A: 1, B: 1, C: 1, P: 1, S: 1, X: 1, R: 1, T: 1, F: 1, o: 1, k: 1, I: 1, W: 1, G: 1, E: 1, U: 1, D: 1, Q0: 1, Q1: 1, w0: 1, w1: 1 };   // 1しゅるいで よい もの
  function newTile16(kind, key, X, Y) {
    var fn = P[kind] && P[kind][key];
    if (!fn) { oldTile16(kind, key, X, Y); return; }   // あたらしい えが ない ものは ver3.2 の え
    var v = SOLO[key] ? 0 : curVar, ck = kind + "|" + key + "|" + v, cv = cache[ck];
    if (!cv) {
      cv = document.createElement("canvas"); cv.width = 32; cv.height = 32;
      var c = cv.getContext("2d");
      fn(c, rng(hash(ck) + 1));
      cache[ck] = cv;
    }
    g.drawImage(cv, X, Y);
  }
  // draw() の カメラと おなじ けいさんで、がめんの いち → マップの いち
  var camKey = "", camX = 0, camY = 0;
  function cam() {
    var k = area + "," + px + "," + py;
    if (k == camKey) return;
    var rows = MAPS[area].rows, W = rows[0].length, H = rows.length;
    camX = W > 16 ? Math.max(0, Math.min(W - 16, px - 7)) : Math.floor((W - 16) / 2);
    camY = H > 15 ? Math.max(0, Math.min(H - 15, py - 7)) : Math.floor((H - 15) / 2);
    camKey = k;
  }
  function at(mx, my) { var rows = MAPS[area].rows; if (my < 0 || my >= rows.length || mx < 0 || mx >= rows[0].length) return ""; return rows[my].charAt(mx); }
  var WET = { w: 1, "~": 1, b: 1, "=": 1 };
  function newDrawTile(t, X, Y, kind) {
    cam();
    var mx = X / 32 + camX, my = Y / 32 + camY;
    curVar = ((mx * 7 + my * 13) % VARIANTS + VARIANTS) % VARIANTS;
    var neon = kind == "town" && MAPS[area].theme == "neon";
    if (kind == "town" && !neon && (t == "l" || t == "b")) {   // ランプ と たきび（ver3.2 と おなじ ところで おなじ うごき）
      newTile16("town", ".", X, Y);
      if (t == "l") lamp(X, Y, (frame >> 4) & 1); else fire(X, Y, (frame >> 2) & 1, (frame >> 3) & 1);
      return;
    }
    oldDrawTile(t, X, Y, kind);
    if ((t == "w" || t == "~") && (kind == "field" || kind == "town")) {   // きしの なみ
      var wob = (frame >> 4) & 1;
      var nb = [at(mx, my - 1), at(mx, my + 1), at(mx - 1, my), at(mx + 1, my)];
      g.fillStyle = "rgba(234,246,255,0.75)";
      if (nb[0] && !WET[nb[0]]) { g.fillRect(X, Y, 32, 2); g.fillRect(X + 3 + wob * 6, Y + 2, 8, 1); g.fillRect(X + 18 - wob * 4, Y + 2, 7, 1); }
      if (nb[1] && !WET[nb[1]]) { g.fillRect(X, Y + 30, 32, 2); g.fillRect(X + 6 - wob * 3, Y + 29, 8, 1); }
      if (nb[2] && !WET[nb[2]]) { g.fillRect(X, Y, 2, 32); g.fillRect(X + 2, Y + 5 + wob * 6, 1, 8); }
      if (nb[3] && !WET[nb[3]]) { g.fillRect(X + 30, Y, 2, 32); g.fillRect(X + 29, Y + 14 - wob * 5, 1, 8); }
    }
    if (t == "#" && !neon && kind != "field") {   // かべの したに かげ
      var below = at(mx, my + 1);
      if (below && below != "#" && below != "d") { g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(X, Y + 28, 32, 4); }
    }
  }

  function glow(x, y, r, col) {
    var gr = g.createRadialGradient(x, y, 1, x, y, r);
    gr.addColorStop(0, col); gr.addColorStop(1, "rgba(255,180,80,0)");
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function lamp(X, Y, on) {
    ell(g, "rgba(0,0,0,0.25)", X + 16, Y + 30, 6, 2);
    R(g, C.ink, X + 14, Y + 12, 4, 19); R(g, "#55505e", X + 15, Y + 12, 2, 19); R(g, C.ink, X + 11, Y + 28, 10, 3);
    R(g, C.ink, X + 9, Y + 1, 14, 13); R(g, on ? "#ffe9a0" : "#ffd25a", X + 10, Y + 3, 12, 9);
    R(g, "#ffffff", X + 12, Y + 4, 2, 4); R(g, C.ink, X + 15, Y + 3, 2, 9); R(g, "#3a3442", X + 8, Y, 16, 2);
    glow(X + 16, Y + 8, 22, on ? "rgba(255,230,150,0.35)" : "rgba(255,210,110,0.28)");
  }
  function fire(X, Y, fl, bob) {
    ell(g, "rgba(0,0,0,0.3)", X + 16, Y + 28, 12, 3);
    R(g, "#4a2e1c", X + 5, Y + 23, 22, 4); R(g, "#6b4423", X + 7, Y + 20, 18, 4); R(g, "#8a5a32", X + 7, Y + 20, 18, 1);
    var top = Y + 4 + bob;
    poly(g, fl ? "#ff7a1a" : "#ff9a2a", [X + 9, Y + 22, X + 12, top + 8, X + 16, top, X + 20, top + 7, X + 23, Y + 22]);
    poly(g, "#ffd24a", [X + 12, Y + 22, X + 14, top + 11, X + 16, top + 6, X + 19, top + 12, X + 20, Y + 22]);
    poly(g, "#fff6c0", [X + 14, Y + 22, X + 16, top + 13, X + 18, Y + 22]);
    glow(X + 16, Y + 16, 26, "rgba(255,170,70," + (fl ? 0.35 : 0.28) + ")");
  }

  // ---------------- せんとうの てき ----------------
  // ver3.2 の かたち（SHAPE）と いろは そのまま。ひかりと かげを かさねて たちあがって みえるように する
  var oldPix = window.pix, ecache = {};
  function newPix(x, y, P0, cols, s, th) {
    if (!(s == 16 && th == 8)) { oldPix(x, y, P0, cols, s, th); return; }   // おおきい てき（せんとう）だけ
    var k = P0.join("") + cols.X + cols.o, cv = ecache[k];
    if (!cv) {
      var W = P0[0].length, H = P0.length;
      cv = document.createElement("canvas"); cv.width = (W + 2) * 16; cv.height = (H + 2) * 16;
      var c = cv.getContext("2d"), keep = window.g;
      window.g = c;   // ver3.2 の pix で したがきする
      try { oldPix(16, 16, P0, cols, 16, 8); } finally { window.g = keep; }
      c.globalCompositeOperation = "source-atop";
      var lg = c.createRadialGradient(cv.width * 0.35, cv.height * 0.25, 8, cv.width * 0.5, cv.height * 0.5, cv.width * 0.75);
      lg.addColorStop(0, "rgba(255,255,255,0.28)"); lg.addColorStop(0.45, "rgba(255,255,255,0)"); lg.addColorStop(1, "rgba(0,0,30,0.38)");
      c.fillStyle = lg; c.fillRect(0, 0, cv.width, cv.height);
      for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {   // うえの ふちに ハイライト、したの ふちに かげ
        if (P0[j].charAt(i) != "X") continue;
        if (j == 0 || P0[j - 1].charAt(i) != "X") { c.fillStyle = "rgba(255,255,255,0.30)"; c.fillRect(16 + i * 16, 16 + j * 16, 16, 3); }
        if (j == H - 1 || P0[j + 1].charAt(i) != "X") { c.fillStyle = "rgba(0,0,30,0.22)"; c.fillRect(16 + i * 16, 16 + j * 16 + 12, 16, 4); }
      }
      ecache[k] = cv;
    }
    g.drawImage(cv, x - 16, y - 16);
  }

  // ---------------- ひと ----------------
  var SKIN = "#f7c99c", SKIN_D = "#dfa577", EYE = "#2a1a1a";
  var pcache = {};
  function bodyCanvas() { var c = document.createElement("canvas"); c.width = 34; c.height = 34; return c; }
  // d: 0 した 1 うえ 2 ひだり（3 みぎ は はんてん）、f: あるき、sh: 0 ふつう 1 ぼうし 2 こども 3 ローブ 4 ひげ
  function paintPerson(c, pal, d, f, sh) {
    var hair = pal[0], cloth = pal[1], pants = dark(cloth, 0.45);
    c.translate(1, 1);
    var robe = sh == 3;
    // あし
    if (!robe) {
      var l = f ? -1 : 0, rr = f ? 1 : 0;
      R(c, pants, 11 + l, 25, 4, 5 - (f ? 1 : 0)); R(c, pants, 17 + rr, 25, 4, 5);
      R(c, "#4a2e1c", 11 + l, 29 - (f ? 1 : 0), 4, 2); R(c, "#4a2e1c", 17 + rr, 29, 4, 2);
    } else {
      R(c, "#4a2e1c", 11 - (f ? 1 : 0), 29, 4, 2); R(c, "#4a2e1c", 17 + (f ? 1 : 0), 29, 4, 2);
    }
    // うで
    var sw = f ? 1 : 0;
    if (d != 2) { R(c, dark(cloth, 0.15), 23, 17 + sw, 3, 6); R(c, SKIN, 23, 22 + sw, 3, 2); }
    if (d != 3) { R(c, lite(cloth, 0.1), 6, 17 - sw + 1, 3, 6); R(c, SKIN, 6, 22 - sw + 1, 3, 2); }
    // からだ
    if (robe) {
      poly(c, cloth, [11, 16, 21, 16, 24, 30, 8, 30]);
      poly(c, lite(cloth, 0.2), [11, 16, 14, 16, 12, 30, 8, 30]);
      poly(c, dark(cloth, 0.25), [19, 16, 21, 16, 24, 30, 20, 30]);
      R(c, C.gold, 15, 17, 2, 10);
    } else {
      c.fillStyle = cloth; rrect(c, 9, 16, 14, 10, 3); c.fill();
      R(c, lite(cloth, 0.22), 10, 17, 2, 8); R(c, dark(cloth, 0.25), 20, 17, 2, 8);
      R(c, dark(cloth, 0.45), 9, 22, 14, 2); R(c, C.gold, 15, 22, 2, 2);
      if (d == 0) R(c, lite(cloth, 0.35), 14, 16, 4, 2);   // えり
    }
    // あたま
    circ(c, SKIN_D, 16.5, 10, 7);
    circ(c, SKIN, 16, 10, 6.6);
    if (robe) {   // フード
      c.fillStyle = hair; c.beginPath(); c.arc(16, 10, 8.5, Math.PI * 0.95, Math.PI * 2.05); c.lineTo(24, 17); c.lineTo(8, 17); c.closePath(); c.fill();
      if (d == 1) circ(c, hair, 16, 11, 8);
      else if (d == 0) { R(c, hair, 7.5, 9, 2.5, 9); R(c, hair, 22, 9, 2.5, 9); }
      else R(c, hair, d == 2 ? 18 : 7, 7, 7, 10);
    } else if (d == 1) {
      circ(c, hair, 16, 9.5, 7.3); R(c, hair, 9, 9, 14, 7);
      R(c, lite(hair, 0.3), 12, 4, 4, 1);
    } else {
      c.fillStyle = hair; c.beginPath(); c.arc(16, 9.5, 7.4, Math.PI, Math.PI * 2); c.fill();
      R(c, hair, 8.6, 8, 14.8, 3);
      if (d == 0) { R(c, hair, 9, 9, 2, 6); R(c, hair, 21, 9, 2, 6); R(c, hair, 12, 10, 3, 1); R(c, hair, 18, 10, 2, 1); }
      else { R(c, hair, 17, 8, 6.5, 9); R(c, hair, 9, 9, 3, 2); }   // ひだりむき：うしろあたまは みぎがわ
      R(c, lite(hair, 0.35), 12, 4, 5, 1); R(c, lite(hair, 0.2), 11, 5, 2, 1);
    }
    // かお
    if (d == 0) {
      R(c, EYE, 12, 11, 2, 3); R(c, EYE, 18, 11, 2, 3); R(c, "#ffffff", 12, 11, 1, 1); R(c, "#ffffff", 18, 11, 1, 1);
      R(c, "#f4a0a0", 10, 14, 2, 1); R(c, "#f4a0a0", 20, 14, 2, 1);
      R(c, SKIN_D, 15, 15, 2, 1);
    } else if (d == 2) {
      R(c, EYE, 11, 11, 2, 3); R(c, "#ffffff", 11, 11, 1, 1); R(c, "#f4a0a0", 10, 14, 2, 1); R(c, SKIN_D, 9, 15, 2, 1);
    }
    if (sh == 4 && d != 1) {   // ひげ
      if (d == 0) { poly(c, hair, [10, 13, 22, 13, 20, 19, 16, 21, 12, 19]); R(c, SKIN, 14, 15, 4, 1); R(c, EYE, 12, 11, 2, 2); R(c, EYE, 18, 11, 2, 2); }
      else poly(c, hair, [8, 13, 16, 13, 14, 19, 10, 20]);
    }
    if (sh == 1) {   // ぼうし
      ell(c, dark(hair, 0.25), 16, 6, 13, 3);
      ell(c, hair, 16, 5.5, 12.5, 2.5);
      c.fillStyle = hair; rrect(c, 10, -1, 12, 7, 3); c.fill();
      R(c, cloth, 10, 3, 12, 2); R(c, lite(hair, 0.3), 12, 0, 4, 1);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  function personSprite(pal, d, f, sh) {
    var k = pal[0] + pal[1] + d + "" + f + (sh || 0);
    if (pcache[k]) return pcache[k];
    var base = bodyCanvas(), bc = base.getContext("2d");
    paintPerson(bc, pal, d == 3 ? 2 : d, f, sh || 0);
    if (d == 3) {   // みぎむき は ひだりむきの はんてん
      var fl = bodyCanvas(), fc = fl.getContext("2d");
      fc.translate(34, 0); fc.scale(-1, 1); fc.drawImage(base, 0, 0); base = fl;
    }
    if (sh == 2) {   // こども：ちいさく
      var sm = bodyCanvas(), sc = sm.getContext("2d");
      sc.imageSmoothingEnabled = false; sc.drawImage(base, 0, 0, 34, 34, 4, 7, 26, 26); base = sm;
    }
    // りんかく
    var sil = bodyCanvas(), sg = sil.getContext("2d");
    sg.drawImage(base, 0, 0); sg.globalCompositeOperation = "source-in"; sg.fillStyle = "rgba(24,16,28,0.92)"; sg.fillRect(0, 0, 34, 34);
    var out = bodyCanvas(), og = out.getContext("2d");
    og.drawImage(sil, -1, 0); og.drawImage(sil, 1, 0); og.drawImage(sil, 0, -1); og.drawImage(sil, 0, 1);
    og.drawImage(base, 0, 0);
    pcache[k] = out;
    return out;
  }
  function newPerson(x, y, pal, d, f, sh) {
    g.drawImage(personSprite(pal, d || 0, f ? 1 : 0, sh || 0), Math.round(x) - 1, Math.round(y) - 1);
  }
  function newShadow(x, y) {
    var gr = g.createRadialGradient(x + 16, y + 31, 1, x + 16, y + 31, 12);
    gr.addColorStop(0, "rgba(0,0,0,0.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.beginPath(); g.ellipse(x + 16, y + 31, 12, 4, 0, 0, 7); g.fill();
  }

  // ---------------- まど ----------------
  function newBox(x, y, w, h) {
    g.save();
    var gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, "#28377e"); gr.addColorStop(1, "#0c1438");
    rrect(g, x + 0.5, y + 0.5, w - 1, h - 1, 7); g.fillStyle = gr; g.fill();
    g.lineWidth = 2; g.strokeStyle = "#05081a"; g.stroke();
    rrect(g, x + 4, y + 4, w - 8, h - 8, 5); g.lineWidth = 2; g.strokeStyle = "#f2f4ff"; g.stroke();
    rrect(g, x + 6.5, y + 6.5, w - 13, h - 13, 3); g.lineWidth = 1; g.strokeStyle = "rgba(130,150,230,0.55)"; g.stroke();
    g.restore();
  }
  function newStatusBox(x, y) {
    newBox(x, y, 124, 134);
    g.fillStyle = "#ffe48a";
    g.fillText(pname, x + 14, y + 12);
    g.fillStyle = "rgba(242,244,255,0.35)"; g.fillRect(x + 12, y + 31, 100, 1);
    var hpCol = dispHp <= 0 ? "#ff5a5a" : dispHp * 4 <= mhp ? "#ffb040" : "#fff";   // のこり HP で いろ
    var rows = [["Lv", lv, "#fff"], ["HP", dispHp, hpCol], ["MP", mp, "#fff"], ["G", gold, "#fff"]];
    for (var ri = 0; ri < 4; ri++) {
      g.fillStyle = "#aab6ee"; g.fillText(rows[ri][0], x + 14, y + 34 + ri * 22);
      var tx = String(rows[ri][1]);
      g.fillStyle = rows[ri][2]; g.fillText(tx, x + 110 - g.measureText(tx).width, y + 34 + ri * 22);
    }
    g.fillStyle = "#fff";
  }

  // ---------------- せんとうの はいけい ----------------
  var IX = 158, IY = 48, IW = 304, IH = 214, HOR = 158;
  function hills(col, base, amp, period, phase) {
    g.fillStyle = col; g.beginPath(); g.moveTo(IX, base + 30);
    for (var x = IX; x <= IX + IW; x += 4) g.lineTo(x, base - amp * (0.6 + 0.4 * Math.sin((x + phase) / period) * Math.sin((x + phase) / (period * 0.37))));
    g.lineTo(IX + IW, base + 30); g.closePath(); g.fill();
  }
  function cloud(x, y, s) {
    g.fillStyle = "rgba(255,255,255,0.92)";
    var p = [[0, 0, 10], [12, -5, 12], [26, 0, 10], [13, 4, 10]];
    for (var i = 0; i < p.length; i++) { g.beginPath(); g.arc(x + p[i][0] * s, y + p[i][1] * s, p[i][2] * s, 0, 7); g.fill(); }
    g.fillStyle = "rgba(190,215,240,0.6)"; g.fillRect(x - 8 * s, y + 6 * s, 42 * s, 3 * s);
  }
  function newBattleBg() {
    newBox(150, 40, 320, 230);
    g.save();
    g.beginPath(); g.rect(IX, IY, IW, IH); g.clip();
    var gr;
    if (battleBg == "cave" || battleBg == "shrine") {
      var sh = battleBg == "shrine";
      gr = g.createLinearGradient(0, IY, 0, IY + IH);
      gr.addColorStop(0, sh ? "#1a1d33" : "#24170f"); gr.addColorStop(0.6, sh ? "#2c3150" : "#3a2818"); gr.addColorStop(1, sh ? "#3b4166" : "#4c3620");
      g.fillStyle = gr; g.fillRect(IX, IY, IW, IH);
      var rock = sh ? "#11131f" : "#140c07";
      g.fillStyle = rock; g.beginPath(); g.moveTo(IX, IY);   // てんじょうの つらら
      for (var x = IX; x <= IX + IW; x += 16) { g.lineTo(x + 8, IY + 18 + ((x * 13) % 23)); g.lineTo(x + 16, IY + 6); }
      g.lineTo(IX + IW, IY); g.closePath(); g.fill();
      poly(g, rock, [IX, IY, IX + 30, IY + 60, IX + 18, IY + 140, IX + 34, IY + IH, IX, IY + IH]);
      poly(g, rock, [IX + IW, IY, IX + IW - 28, IY + 70, IX + IW - 16, IY + 150, IX + IW - 30, IY + IH, IX + IW, IY + IH]);
      g.fillStyle = sh ? "rgba(140,160,255,0.08)" : "rgba(255,170,90,0.07)"; g.beginPath(); g.ellipse(310, 170, 120, 70, 0, 0, 7); g.fill();
      g.fillStyle = sh ? "#2a2f4a" : "#3a2a1a"; g.fillRect(IX, 226, IW, 36);
      g.fillStyle = "rgba(0,0,0,0.25)"; for (var k = 0; k < 6; k++) g.fillRect(IX + 20 + k * 50, 232 + (k % 2) * 10, 22, 3);
    } else if (battleBg == "tower") {
      gr = g.createLinearGradient(0, IY, 0, IY + IH); gr.addColorStop(0, "#1b1630"); gr.addColorStop(1, "#3a2f58");
      g.fillStyle = gr; g.fillRect(IX, IY, IW, IH);
      for (var row = 0; row < 9; row++) for (var col = -1; col < 11; col++) {   // れんが
        g.fillStyle = (row + col) % 3 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.12)";
        g.fillRect(IX + col * 32 + (row & 1 ? 16 : 0) + 1, IY + row * 20 + 1, 30, 18);
      }
      g.fillStyle = "#231c3c"; g.fillRect(IX, 222, IW, 40);   // ゆか
      g.strokeStyle = "rgba(160,140,220,0.25)"; g.lineWidth = 1;
      for (var lx = -6; lx <= 6; lx++) { g.beginPath(); g.moveTo(310 + lx * 18, 222); g.lineTo(310 + lx * 60, 262); g.stroke(); }
      var fl = (frame >> 2) & 1;
      var tx = [190, 430];
      for (var ti = 0; ti < 2; ti++) {   // たいまつ
        var tg = g.createRadialGradient(tx[ti], 110, 2, tx[ti], 110, 46 + fl * 4);
        tg.addColorStop(0, "rgba(255,190,90,0.45)"); tg.addColorStop(1, "rgba(255,120,40,0)");
        g.fillStyle = tg; g.fillRect(tx[ti] - 60, 50, 120, 120);
        g.fillStyle = "#4a3a2a"; g.fillRect(tx[ti] - 2, 112, 4, 18);
        g.fillStyle = fl ? "#ffb040" : "#ffd060"; g.beginPath(); g.ellipse(tx[ti], 106 - fl, 4, 8, 0, 0, 7); g.fill();
        g.fillStyle = "#fff3c0"; g.beginPath(); g.ellipse(tx[ti], 108, 2, 4, 0, 0, 7); g.fill();
      }
    } else if (battleBg == "town") {
      gr = g.createLinearGradient(0, IY, 0, IY + IH); gr.addColorStop(0, "#8ac6f0"); gr.addColorStop(0.5, "#d9eefa"); gr.addColorStop(0.5, "#d8b27a"); gr.addColorStop(1, "#b88d55");
      g.fillStyle = gr; g.fillRect(IX, IY, IW, IH);
      var hx = [IX - 10, IX + 70, IX + 170, IX + 240];
      for (var hi = 0; hi < 4; hi++) {
        var w = 70, hh = 50 + (hi % 2) * 14, by = 155;
        g.fillStyle = "#efe6cf"; g.fillRect(hx[hi], by - hh, w, hh);
        g.fillStyle = hi % 2 ? "#3d63b0" : "#c0453a"; poly(g, g.fillStyle, [hx[hi] - 6, by - hh, hx[hi] + w / 2, by - hh - 26, hx[hi] + w + 6, by - hh]);
        g.fillStyle = "#8fd0ff"; g.fillRect(hx[hi] + 12, by - hh + 14, 12, 12); g.fillRect(hx[hi] + 46, by - hh + 14, 12, 12);
      }
      g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(IX, 155, IW, 6);
    } else {   // そうげん
      gr = g.createLinearGradient(0, IY, 0, HOR);
      gr.addColorStop(0, "#3f86de"); gr.addColorStop(0.7, "#8cc6f4"); gr.addColorStop(1, "#d6eefc");
      g.fillStyle = gr; g.fillRect(IX, IY, IW, HOR - IY);
      var drift = (frame >> 2) % 400;
      cloud(IX + ((40 + drift) % 400) - 50, 72, 0.9);
      cloud(IX + ((210 + drift * 0.7) % 400) - 50, 96, 0.7);
      cloud(IX + ((330 + drift * 0.5) % 400) - 50, 64, 0.6);
      hills("#9cb8d8", HOR, 40, 31, 0);   // とおくの やま
      hills("#6fae5c", HOR + 2, 22, 23, 90);   // ちかくの おか
      gr = g.createLinearGradient(0, HOR, 0, IY + IH); gr.addColorStop(0, "#67b04f"); gr.addColorStop(1, "#3d8436");
      g.fillStyle = gr; g.fillRect(IX, HOR, IW, IY + IH - HOR);
      g.fillStyle = "rgba(255,255,255,0.06)";
      for (var b = 0, yy = HOR + 4; yy < IY + IH; b++, yy += 4 + b * 3) g.fillRect(IX, yy, IW, 1 + (b >> 1));
      var rr = rng(9);
      for (var t2 = 0; t2 < 26; t2++) {   // くさむら
        var gx2 = IX + rr() * IW, gy2 = HOR + 8 + rr() * (IH - 50 - 10);
        g.fillStyle = "#2f6e2e"; g.fillRect(gx2, gy2, 1, 3); g.fillRect(gx2 + 2, gy2 - 1, 1, 4); g.fillRect(gx2 + 4, gy2 + 1, 1, 2);
      }
    }
    // てきの かげ
    gr = g.createRadialGradient(310, 236, 4, 310, 236, 80);
    gr.addColorStop(0, "rgba(0,0,0,0.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.beginPath(); g.ellipse(310, 236, 80, 12, 0, 0, 7); g.fill();
    g.restore();
  }

  // ---------------- タイトルの はいけい ----------------
  var stars = (function () { var r = rng(2026), o = []; for (var i = 0; i < 90; i++) o.push([r() * 512, r() * 330, r() < 0.15 ? 2 : 1, r() * 64]); return o; })();
  function newTitleBg() {
    var gr = g.createLinearGradient(0, 0, 0, 480);
    gr.addColorStop(0, "#070a24"); gr.addColorStop(0.55, "#1f1a52"); gr.addColorStop(0.85, "#5a3a6e"); gr.addColorStop(1, "#8a5a6a");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 480);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i], tw = 0.45 + 0.55 * Math.abs(Math.sin((frame + s[3] * 9) / 24));
      g.fillStyle = "rgba(255,255,240," + tw.toFixed(2) + ")"; g.fillRect(Math.floor(s[0]), Math.floor(s[1]), s[2], s[2]);
    }
    var mg = g.createRadialGradient(430, 210, 4, 430, 210, 60);   // つき
    mg.addColorStop(0, "rgba(255,250,220,0.35)"); mg.addColorStop(1, "rgba(255,250,220,0)");
    g.fillStyle = mg; g.fillRect(360, 140, 140, 140);
    circ(g, "#fff8dc", 430, 210, 16); circ(g, "#efe4bc", 425, 206, 3); circ(g, "#efe4bc", 436, 216, 2);
    g.fillStyle = "#2a2148"; g.beginPath(); g.moveTo(0, 480);   // とおくの やま
    for (var x = 0; x <= 512; x += 8) g.lineTo(x, 400 - 46 * Math.abs(Math.sin(x / 90)) - 18 * Math.sin(x / 33));
    g.lineTo(512, 480); g.fill();
    var cx = 60, cy = 452;   // しろの シルエット
    g.fillStyle = "#120e26";
    g.fillRect(cx, cy - 56, 80, 56); g.fillRect(cx - 14, cy - 80, 22, 80); g.fillRect(cx + 72, cy - 80, 22, 80); g.fillRect(cx + 28, cy - 98, 24, 98);
    poly(g, "#120e26", [cx - 18, cy - 80, cx - 3, cy - 104, cx + 12, cy - 80]);
    poly(g, "#120e26", [cx + 68, cy - 80, cx + 83, cy - 104, cx + 98, cy - 80]);
    poly(g, "#120e26", [cx + 24, cy - 98, cx + 40, cy - 128, cx + 56, cy - 98]);
    g.fillStyle = (frame >> 4) & 1 ? "#ffd270" : "#ffc050";
    g.fillRect(cx + 37, cy - 84, 6, 8); g.fillRect(cx - 6, cy - 64, 5, 7); g.fillRect(cx + 80, cy - 64, 5, 7); g.fillRect(cx + 20, cy - 34, 6, 8); g.fillRect(cx + 54, cy - 34, 6, 8);
    g.fillStyle = "#0b0818"; g.beginPath(); g.moveTo(0, 480);   // てまえの おか
    for (var x2 = 0; x2 <= 512; x2 += 8) g.lineTo(x2, 452 - 10 * Math.sin(x2 / 70 + 1));
    g.lineTo(512, 480); g.fill();
    g.fillStyle = "rgba(0,0,0,0.35)"; rrect(g, 166, 262, 180, 112, 10); g.fill();   // メニューの した
  }

  // ---------------- 置き換え ----------------
  window.tile16 = newTile16;
  window.drawTile = newDrawTile;
  window.person = newPerson;
  window.shadow = newShadow;
  window.box = newBox;
  window.statusBox = newStatusBox;
  window.drawBattleBg = newBattleBg;
  window.drawTitleBg = newTitleBg;
  window.pix = newPix;
  window.CQ_GFX = "remake-2026-12";   // しらべる よう
})();
