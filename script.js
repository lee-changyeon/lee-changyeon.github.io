/* 이창연 랜딩페이지 인터랙션 */
(function () {
  'use strict';


  var root = document.documentElement;
  root.classList.add('js');

  /* ---------- 테마 전환 ---------- */
  var themeBtn = document.getElementById('themeToggle');
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    themeBtn.setAttribute('aria-label', t === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
    if (themeMeta) themeMeta.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim() || (t === 'dark' ? '#14171f' : '#ffffff'));
  }
  applyTheme(root.getAttribute('data-theme') || 'light');
  themeBtn.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('theme', next); } catch (e) {}
  });

  /* ---------- 모바일 메뉴 ---------- */
  var menuBtn = document.getElementById('menuToggle');
  var mobileNav = document.getElementById('mobileNav');
  function setMenu(open) {
    mobileNav.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
  }
  menuBtn.addEventListener('click', function () { setMenu(mobileNav.hidden); });
  mobileNav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !mobileNav.hidden) setMenu(false); });

  /* ---------- GNB 스크롤 상태 & 모바일 고정 CTA ---------- */
  var gnb = document.querySelector('.gnb');
  var stickyCta = document.querySelector('.sticky-cta');
  var hero = document.getElementById('home');
  var contact = document.getElementById('contact');
  function onScroll() {
    var y = window.scrollY;
    gnb.classList.toggle('is-scrolled', y > 8);
    var pastHero = y > hero.offsetTop + hero.offsetHeight * 0.6;
    var nearContact = contact.getBoundingClientRect().top < window.innerHeight * 0.85;
    stickyCta.classList.toggle('is-shown', pastHero && !nearContact);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- 현재 섹션 메뉴 강조 ---------- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.gnb__nav a[href^="#"]'));
  if ('IntersectionObserver' in window) {
    var sectionObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (a) {
          a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach(function (a) {
      var s = document.querySelector(a.getAttribute('href'));
      if (s) sectionObs.observe(s);
    });
  }

  /* ---------- 모달 ---------- */
  function openModal(dlg) {
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }
  document.querySelectorAll('[data-modal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var dlg = document.getElementById(btn.getAttribute('data-modal'));
      if (dlg) openModal(dlg);
    });
  });
  document.querySelectorAll('dialog.modal').forEach(function (dlg) {
    dlg.querySelector('.modal__close').addEventListener('click', function () { dlg.close(); });
    // 바깥(배경) 클릭 시 닫기
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  });

  /* ---------- 자격증 이미지: 없으면 자리표시 ---------- */
  document.querySelectorAll('.cred__thumb img').forEach(function (img) {
    function missing() { img.parentElement.classList.add('is-missing'); }
    if (img.complete && img.naturalWidth === 0) missing();
    img.addEventListener('error', missing);
  });
  var certModal = document.getElementById('certModal');
  var certImg = document.getElementById('certImg');
  var certTitle = document.getElementById('certTitle');
  var certMissing = document.getElementById('certMissing');
  document.querySelectorAll('[data-cert]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var title = btn.getAttribute('data-title');
      certTitle.textContent = title;
      certImg.alt = title;
      certImg.hidden = false;
      certMissing.hidden = true;
      certImg.onerror = function () { certImg.hidden = true; certMissing.hidden = false; };
      certImg.src = btn.getAttribute('data-cert');
      openModal(certModal);
    });
  });

})();

// 모션 로고(상단 바 이름 앞): 영상의 회색 배경을 지워 투명하게 그린다.
// 배경은 매끈한 회색 그라데이션이라, 줄마다 원 바깥 양 끝 색을 이어 배경판을 만들고
// 그 배경판과 차이가 나는 픽셀(로고)만 남긴다.
(function () {
  var box = document.querySelector('.motion-logo');
  if (!box) return;
  var video = box.querySelector('video');
  var canvas = box.querySelector('canvas');
  var ctx = canvas && canvas.getContext && canvas.getContext('2d', { willReadFrequently: true });
  if (!video || !ctx) return;

  // 원본(1280x720)에서 로고가 움직이는 범위 전체를 담는 정사각형.
  // 로고가 회전하며 점점 커지므로(지름 약 460 → 580px) 원 모양으로 자르지 않는다.
  var SX = 310, SY = 45, SS = 660;
  var N = canvas.width;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function draw() {
    ctx.drawImage(video, SX, SY, SS, SS, 0, 0, N, N);
    var img;
    try { img = ctx.getImageData(0, 0, N, N); } catch (e) { box.classList.remove('is-keyed'); return false; }
    var fadeTop = N * 0.945; // 그 아래는 바닥 그림자 자리
    var d = img.data, m = Math.max(2, Math.round(N * 0.008)), w = Math.max(3, Math.round(N * 0.02));
    for (var y = 0; y < N; y++) {
      var row = y * N * 4, lr = 0, lg = 0, lb = 0, rr = 0, rg = 0, rb = 0, i, k;
      for (i = m; i < m + w; i++) { k = row + i * 4; lr += d[k]; lg += d[k + 1]; lb += d[k + 2]; }
      for (i = N - m - w; i < N - m; i++) { k = row + i * 4; rr += d[k]; rg += d[k + 1]; rb += d[k + 2]; }
      lr /= w; lg /= w; lb /= w; rr /= w; rg /= w; rb /= w;
      for (var x = 0; x < N; x++) {
        k = row + x * 4;
        var t = x / (N - 1);
        var br = lr + (rr - lr) * t, bg = lg + (rg - lg) * t, bb = lb + (rb - lb) * t;
        var diff = Math.max(Math.abs(d[k] - br), Math.abs(d[k + 1] - bg), Math.abs(d[k + 2] - bb));
        var hi = Math.max(d[k], d[k + 1], d[k + 2]), lo = Math.min(d[k], d[k + 1], d[k + 2]);
        // 바닥 그림자(채도 없고 배경보다 조금 어두운 회색)는 배경으로 본다
        var shadow = hi - lo < 22 && hi < Math.max(br, bg, bb) && diff < 40;
        var a = shadow ? 0 : (diff - 6) / 10; a = a < 0 ? 0 : a > 1 ? 1 : a;
        if (y > fadeTop) a *= Math.max(0, 1 - (y - fadeTop) / (N * 0.02));
        d[k + 3] = a * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  var visible = true;
  function loop() {
    if (!video.paused && visible) draw();
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop);
    else requestAnimationFrame(loop);
  }

  function start() {
    box.classList.add('is-keyed');
    if (!draw()) return;
    if (reduce) { video.pause(); return; }
    loop();
  }

  if (reduce) { video.removeAttribute('autoplay'); video.pause(); }
  if (video.readyState >= 2) start(); else video.addEventListener('loadeddata', start, { once: true });

  // 화면 밖에 있으면 멈춰 둔다
  if ('IntersectionObserver' in window && !reduce) {
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible) { var p = video.play(); if (p && p.catch) p.catch(function () {}); } else video.pause();
    }).observe(box);
  }
})();
