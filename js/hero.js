/* オープニング（仕様書 §6-1）。
   晴天の空を背景にカワセミが左下から右上へ飛び過ぎ、羽根が1枚ひらひら落ちてから、空が晴れてページが開く */
(function () {
  'use strict';

  var root = document.documentElement;
  var hero = document.getElementById('top');
  var layer = document.querySelector('.flight');
  var bird = layer && layer.querySelector('.flight__bird');
  var veil = layer && layer.querySelector('.flight__veil');
  var feather = layer && layer.querySelector('.flight__feather');
  var charBox = document.getElementById('heroChar');
  if (!hero) return;

  var heroItems = Array.prototype.slice.call(document.querySelectorAll('[data-hero]'));

  // 全て最終状態にする（動き抑制・失敗時のフォールバック）
  function showAll() {
    hero.classList.add('is-land', 'is-q', 'is-e', 'is-done');
    heroItems.forEach(function (el) { el.classList.add('is-in'); });
    if (layer) layer.hidden = true;
  }

  if (root.classList.contains('rm') || !layer || !bird || !veil || !charBox) { showAll(); return; }

  try {
    var seen = false;
    try {
      seen = !!sessionStorage.getItem('alcedoSeen');
      sessionStorage.setItem('alcedoSeen', '1');
    } catch (e) { /* sessionStorage が使えなくても通常版で進める */ }

    // 時間（秒）。同じタブでの再訪は全体を短くする
    var SPEED = seen ? 0.55 : 1;
    var FLY = 0.85 * SPEED;         // 鳥が画面を横切る時間。新幹線のように一瞬で抜ける
        var FALL = 3.4 * SPEED;         // 羽根が画面の上から下まで落ちる時間
    var FEATHER_X = 0.5;            // 羽根が落ちてくる横位置（画面幅に対する比）
    var TRAIL_TEXT = 'Alcedo';      // 鳥が飛び去ったあとに出す文字
    var TRAIL_STAGGER = 0.045;      // 1文字ずつ出す間隔（秒）。A から o まで一気に
    var TRAIL_IN = 0.2;             // 1文字が滑り込む時間（秒）
    var FADE = 0.7;                 // 空が晴れてページが見えるまで
    var FADE_AT_FALL = 0.72;        // 羽根の落下がここまで進んだら空を晴らし始める
    var BANG_DELAY = 0.6;           // ページが見えてから「？」→「！」まで

    var SWAY_CYCLES = 2.0;          // 落下中に左右へ振れる回数
    var SWAY_AMP = 0.085;           // 振れ幅（画面幅に対する比）
    var SWAY_TILT = 34;             // 振れに合わせた傾き（度）

    var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
    var bez = function (p0, p1, p2, p3, t) {
      var u = 1 - t;
      return {
        x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
        y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
      };
    };

    var W = window.innerWidth, H = window.innerHeight;
    var cr = charBox.getBoundingClientRect();
    var baseW = clamp(cr.width * 0.9, 220, 480);
    var baseH = baseW; // 生成画像は正方形
    var ROT_BASE = 32; // 画像の鳥はもともと右上（約 -32°）を向いている。進行方向に合わせる補正
    var frame2 = bird.querySelector('.fb--2');
    if (frame2) {
      // 2コマ目が読めたときだけ羽ばたきを有効にする（無ければ1コマ＋上下動）
      var on2 = function () { if (frame2.naturalWidth > 0) bird.classList.add('has-2'); };
      if (frame2.complete) on2(); else frame2.addEventListener('load', on2);
      frame2.addEventListener('error', function () { frame2.style.display = 'none'; });
    }
    bird.style.width = baseW + 'px';
    bird.style.height = baseH + 'px';

    // 羽根の画像が読めなければ羽根は出さず、待ち時間も省く
    var featherOk = !!feather;
    if (feather) feather.addEventListener('error', function () { featherOk = false; feather.style.display = 'none'; });

    // 軌道: 左下の画面外 → 右上の画面外へ抜ける
    var P0 = { x: -0.14 * W, y: 1.10 * H }, C1 = { x: 0.20 * W, y: 0.95 * H };
    var C2 = { x: 0.58 * W, y: 0.46 * H }, P3 = { x: 1.16 * W, y: -0.16 * H };
    var F0 = { x: FEATHER_X * W, y: -0.08 * H }; // 羽根は画面の一番上から落ちてくる
    var fallDist = H * 1.08 - F0.y;

    // 鳥が飛び去ったあと、画面中央に横書きでチーム名を出す（A から o へ、しゅっと走らせる）
    var trail = null, letters = [];
    try {
      trail = document.createElement('div');
      trail.className = 'flight__name';
      Array.from(TRAIL_TEXT).forEach(function (ch) {
        var sp = document.createElement('span');
        sp.textContent = ch; sp.style.opacity = '0';
        trail.appendChild(sp); letters.push(sp);
      });
      layer.insertBefore(trail, bird);
    } catch (e) { trail = null; letters = []; /* 文字が出せなくても演出は続ける */ }

    var l1 = document.querySelector('[data-hero="l1"]');
    var l2 = document.querySelector('[data-hero="l2"]');
    var others = heroItems.filter(function (el) { return el !== l1 && el !== l2; });
    var done = { open: false, bang: false, fin: false, trail: false };
    var start = null;

    function frame(now) {
      if (start === null) start = now;
      var t = (now - start) / 1000;

      // 鳥
      var k = clamp(t / FLY, 0, 1);
      var pos = bez(P0, C1, C2, P3, k);
      var q = bez(P0, C1, C2, P3, Math.min(1, k + 0.02));
      var rot = clamp(Math.atan2(q.y - pos.y, q.x - pos.x) * 180 / Math.PI + ROT_BASE, -45, 45);
      bird.style.transform = 'translate(' + (pos.x - baseW / 2) + 'px,' + (pos.y - baseH / 2) + 'px) rotate(' + rot + 'deg)';
      if (k >= 1) bird.style.opacity = '0';

      // 鳥が飛び去ったら、軌跡の文字を出し、同時に羽根が一番上から左右に振れながら落ちてくる
      var tf = t - FLY;
      if (trail && tf >= 0) {
        // 左から順に、右へ滑り込みながら出す（CSS アニメーションに頼らずここで制御する）
        for (var i = 0; i < letters.length; i++) {
          var lk = clamp((tf - i * TRAIL_STAGGER) / TRAIL_IN, 0, 1);
          var le = 1 - Math.pow(1 - lk, 3);
          letters[i].style.opacity = String(le);
          letters[i].style.transform = 'translateX(' + ((1 - le) * -0.7) + 'em) skewX(' + ((1 - le) * -24) + 'deg)';
        }
      }
      var fk = featherOk ? clamp(tf / FALL, 0, 1) : (tf >= 0 ? 1 : 0);
      if (featherOk && tf >= 0) {
        var phase = fk * SWAY_CYCLES * 2 * Math.PI;
        var fx = F0.x + Math.sin(phase) * SWAY_AMP * W;
        // 振れの端でふわっと浮く（落下速度に緩急をつける）
        var fy = F0.y + fk * fallDist - Math.abs(Math.sin(phase)) * 0.035 * H;
        var tilt = Math.cos(phase) * SWAY_TILT;
        var fw = feather.offsetWidth || 90;
        feather.style.opacity = String(clamp(tf / 0.25, 0, 1));
        feather.style.transform = 'translate(' + (fx - fw / 2) + 'px,' + (fy - fw / 2) + 'px) rotate(' + tilt + 'deg)';
      }

      // 空を晴らしてページを開く
      var openAt = FLY + (featherOk ? FALL * FADE_AT_FALL : 1.2);
      var vk = clamp((t - openAt) / FADE, 0, 1);
      veil.style.opacity = String(1 - vk);
      if (feather && vk > 0) feather.style.opacity = String(1 - vk);
      if (trail && vk > 0) trail.style.opacity = String(1 - vk);

      if (!done.open && t >= openAt) {
        done.open = true;
        hero.classList.add('is-land', 'is-q'); // 「？」のキャラ
        if (others[0]) others[0].classList.add('is-in');
        if (l1) l1.classList.add('is-in');
      }
      if (!done.bang && t >= openAt + BANG_DELAY) {
        done.bang = true;
        hero.classList.add('is-e'); // 「！」に切り替え
        if (l2) l2.classList.add('is-in');
        others.slice(1).forEach(function (el, i) { el.style.setProperty('--d', String(i * 2)); el.classList.add('is-in'); });
      }
      if (t >= openAt + Math.max(FADE, BANG_DELAY) + 0.1 && !done.fin) { done.fin = true; showAll(); return; }
      requestAnimationFrame(frame);
    }

    // 最後の保険: 何かで止まっても数秒後に最終状態にする
    setTimeout(function () { if (!done.fin) { done.fin = true; showAll(); } }, (FLY + FALL + FADE + 3) * 1000);
    requestAnimationFrame(frame);
  } catch (err) {
    console.error('hero.js:', err);
    showAll();
  }
})();
