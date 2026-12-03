/* 강좌 하위 페이지 공통 스크립트: 테마 전환, 돌아가기, 등장 애니메이션 */
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');

  /* ---------- 테마 전환 (메인 페이지와 같은 저장값 사용) ---------- */
  var themeBtn = document.getElementById('themeToggle');
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    if (themeBtn) themeBtn.setAttribute('aria-label', t === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
  }
  applyTheme(root.getAttribute('data-theme') || 'light');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem('theme', next); } catch (e) {}
    });
  }

  /* ---------- 돌아가기 ----------
     메인 페이지에서 들어왔으면 브라우저 '뒤로'로 돌아가 원래 스크롤 위치를 유지하고,
     주소로 바로 들어왔다면 메인 페이지의 FOR YOU 박스 위치로 이동합니다. */
  var FALLBACK = '../index.html#for-you';
  function cameFromSite() {
    try {
      if (!document.referrer) return false;
      var ref = new URL(document.referrer);
      return ref.origin === location.origin && ref.href !== location.href;
    } catch (e) { return false; }
  }
  function goBack(e) {
    if (e) e.preventDefault();
    if (cameFromSite() && history.length > 1) history.back();
    else location.href = FALLBACK;
  }
  document.querySelectorAll('[data-back]').forEach(function (el) {
    // data-back="../index.html#course"처럼 값을 주면 그 위치로, 비어 있으면 FOR YOU 위치로 돌아감
    var target = el.getAttribute('data-back') || FALLBACK;
    el.setAttribute('href', target); // 스크립트가 꺼져 있어도 동작하도록
    el.addEventListener('click', function (e) {
      e.preventDefault();
      if (cameFromSite() && history.length > 1) history.back();
      else location.href = target;
    });
  });

  /* ---------- 등장 애니메이션 ---------- */
  var reveals = document.querySelectorAll('.reveal');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !reduce) {
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-visible');
        obs.unobserve(en.target);
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) {
      if (el.closest('.sub-hero')) el.classList.add('is-visible');
      else obs.observe(el);
    });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  }
})();
