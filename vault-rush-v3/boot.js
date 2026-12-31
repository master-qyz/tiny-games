// 加载页的脚本，原样塞进 index.html，不等任何东西就跑。网页版里 __LOAD 是构建时写好的清单（vite.config.js）：
// 先把进标题要用的几块下完，边下边走进度条，再放游戏本体进来。桌面版和开发时没有清单，只走后半段。
(function () {
  var P = window.__LOAD, box = document.getElementById('boot'), $ = function (s) { return box.querySelector(s); }, ls = {}, zh;
  try { ls = JSON.parse(localStorage.getItem('vault-rush-prefs-v3') || '{}'); } catch (e) { /* 没有存储 */ }
  // 和 i18n.js 一样的先后：玩家选过的、网址里的、桌面版给的、浏览器的
  var ok = function (v) { return v === 'zh' || v === 'en'; }, ask = new URLSearchParams(location.search).get('lang');
  zh = /^zh/i.test(ok(ls.lang) ? ls.lang : ok(ask) ? ask : (window.desktop && window.desktop.lang) || (navigator.languages || [navigator.language || 'zh']).find(function (x) { return /^(zh|en)/i.test(x); }) || 'en');
  var say = $('span'), num = $('.bt-n'), bar = $('.bt-t i'), track = $('.bt-t'), hint = $('.bt-m em'), at = 0, shown = 0, stop = false;
  var TIPS = zh
    ? ['正在给面包车热身，它起床气比较大', '正在跟金条讲道理', '正在教保安数到三', '正在确认银行还在原地', '正在把钞票按味道分类', '正在练习“我什么都没看见”的表情', '正在给猫系好安全带', '正在撬锁，别出声']
    : ["Warming up the van. It's not a morning van", 'Reasoning with the gold bars', 'Teaching the guards to count to three', 'Checking the bank is still there', 'Sorting the cash by smell', 'Practising our innocent faces', 'Buckling up the cat', 'Picking the lock. Shh'];
  var t = Math.floor(Date.now() / 1000) % TIPS.length, tip = function () { if (!stop) say.textContent = TIPS[t++ % TIPS.length] + (zh ? '……' : '…'); };
  tip(); var turn = setInterval(tip, 3200), slow = setTimeout(function () { if (P && at < .6) hint.textContent = zh ? '第一次打开要下载约 3 MB，以后会快很多' : 'First visit downloads about 3 MB. Next time is much faster'; }, 5000);
  // 图后到，先看底色。竖屏用竖图
  var art = $('.bt-art'), logo = $('.bt-logo'), show = function (i, src) { return new Promise(function (ok) { i.fetchPriority = 'high'; i.onload = function () { i.classList.add('on'); ok(); }; i.onerror = function () { i.remove(); ok(); }; i.src = src; }); };
  var pics = Promise.all([show(logo, 'boot/logo-' + (zh ? 'zh' : 'en') + '.webp'), show(art, 'boot/' + (innerHeight > innerWidth ? 'tall' : 'wide') + '.webp')]);
  // 条由浏览器自己补间，主线程忙着搭街的时候也照样往前走
  function go(p, ms) { if (p <= at) return; at = p; bar.style.transition = 'transform ' + (ms || 350) + 'ms ' + (ms ? 'linear' : 'ease-out'); bar.style.transform = 'translateX(' + (p * 100 - 100) + '%)'; count(); }
  function count() { cancelAnimationFrame(count.id); count.id = requestAnimationFrame(function () { shown += Math.max(.002, (at - shown) * .12); if (shown > at) shown = at; var n = Math.round(shown * 100); num.textContent = n + '%'; track.setAttribute('aria-valuenow', n); if (shown < at) count(); }); }
  function end() { stop = true; clearInterval(turn); clearTimeout(slow); }
  function fail(text, retry) {
    end(); say.textContent = text; if ($('button')) return; var b = document.createElement('button'); b.type = 'button'; b.textContent = zh ? '再试一次' : 'Try again'; b.onclick = retry; box.appendChild(b); b.focus();
  }
  // 换一个没见过的网址，绕开浏览器手里的旧页面：刚发新版时，旧页面要的那几块可能已经换掉了
  function fresh() { var u = new URL(location.href); u.searchParams.set('v', Date.now().toString(36)); location.replace(u); }
  window.__boot = { go: go, fail: fail, done: function () { end(); go(1); num.textContent = '100%'; box.classList.add('out'); setTimeout(function () { box.remove(); }, 460); } };
  if (!P) return;
  var got = 0, all = P.files.reduce(function (s, f) { return s + f[1]; }, 0), DOWN = .72, tries = 0;
  function one(f) {
    var mine = 0, add = function (n) { mine += n; got += n; go(Math.min(1, got / all) * DOWN); };
    return fetch(f[0]).then(function (r) {
      if (!r.ok) { var e = new Error(r.status); e.gone = r.status === 404; throw e; }
      if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { add(b.byteLength); });
      var rd = r.body.getReader(); return (function next() { return rd.read().then(function (x) { if (x.done) return; add(x.value.length); return next(); }); })();
    }).catch(function (e) { got -= mine; throw e; });
  }
  function css(u) { return new Promise(function (ok, no) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = u; l.onload = ok; l.onerror = no; document.head.appendChild(l); }); }
  function load() {
    Promise.all(P.files.map(one)).then(function () { return Promise.all(P.css.map(css)); }).then(function () {
      var s = document.createElement('script'); s.type = 'module'; s.src = P.js; s.onerror = function () { fail(zh ? '游戏没下完整' : 'The download was incomplete', fresh); }; document.body.appendChild(s);
    }).catch(function (e) {
      if (e && e.gone && !/[?&]v=/.test(location.search)) return fresh();
      if (++tries < 3) return setTimeout(load, 900 * tries);
      fail(zh ? '网络断了，没下完' : 'Connection lost before it finished', fresh);
    });
  }
  // 图先下（一百多 KB），画面出来了再下游戏；图太慢就不等它
  Promise.race([pics, new Promise(function (ok) { setTimeout(ok, 1500); })]).then(load);
})();
