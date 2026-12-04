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
