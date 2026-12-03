/* 이창연 랜딩페이지 인터랙션 */
(function () {
  'use strict';

  // ★ 문의를 받을 이메일 주소를 여기에 넣으세요. 비어 있으면 문의 양식이 안내 문구만 보여줍니다.
  var CONTACT_EMAIL = '';

  var root = document.documentElement;
  root.classList.add('js');

  /* ---------- 테마 전환 ---------- */
  var themeBtn = document.getElementById('themeToggle');
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    themeBtn.setAttribute('aria-label', t === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
    if (themeMeta) themeMeta.setAttribute('content', t === 'dark' ? '#14171f' : '#faf7f2');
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
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.gnb__nav a'));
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

  /* ---------- 등장 애니메이션 & 숫자 카운트업 ---------- */
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countUp(el) {
    var to = parseInt(el.getAttribute('data-to'), 10);
    if (reduceMotion || to <= 1) { el.textContent = to; return; }
    var start = null, dur = 900;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    }
    el.textContent = '0';
    requestAnimationFrame(step);
  }
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    var revealObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        // 같은 줄의 형제 요소는 순서대로 살짝 늦게 나타나게
        var siblings = Array.prototype.filter.call(el.parentElement.children, function (c) { return c.classList.contains('reveal'); });
        el.style.transitionDelay = Math.min(siblings.indexOf(el), 5) * 70 + 'ms';
        el.classList.add('is-visible');
        el.querySelectorAll('.count').forEach(countUp);
        revealObs.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(function (el) {
      // 첫 화면(히어로)은 관찰자를 기다리지 않고 바로 표시
      if (el.closest('.hero')) {
        el.classList.add('is-visible');
        return;
      }
      revealObs.observe(el);
    });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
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

  /* ---------- 문의 양식 ---------- */
  var form = document.getElementById('contactForm');
  var status = document.getElementById('formStatus');
  function setStatus(msg, isError) {
    status.textContent = msg;
    status.classList.toggle('is-error', !!isError);
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var invalid = null;
    form.querySelectorAll('[required]').forEach(function (f) {
      var ok = f.type === 'checkbox' ? f.checked : f.value.trim() !== '';
      f.classList.toggle('is-invalid', !ok);
      if (!ok && !invalid) invalid = f;
    });
    if (invalid) {
      setStatus(invalid.type === 'checkbox' ? '개인정보 수집·이용에 동의해 주세요.' : '필수 항목(*)을 모두 입력해 주세요.', true);
      invalid.focus();
      return;
    }
    if (!CONTACT_EMAIL) {
      setStatus('문의 접수 창구를 준비 중입니다. 강좌 신청은 위 “퍼실리테이션 강좌 신청” 링크를 이용해 주세요.', true);
      return;
    }
    var d = new FormData(form);
    var subject = '[섭외 문의] ' + d.get('type') + ' - ' + d.get('org') + ' ' + d.get('name');
    var body = [
      '이름: ' + d.get('name'),
      '소속: ' + d.get('org'),
      '연락처: ' + d.get('contact'),
      '문의 유형: ' + d.get('type'),
      '희망 일정: ' + (d.get('date') || '-'),
      '예상 인원: ' + (d.get('people') || '-'),
      '',
      d.get('message')
    ].join('\n');
    window.location.href = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    setStatus('메일 앱이 열리면 내용을 확인하고 보내 주세요.');
  });
  form.addEventListener('input', function (e) {
    if (e.target.classList.contains('is-invalid')) e.target.classList.remove('is-invalid');
  });
})();
