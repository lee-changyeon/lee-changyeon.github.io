/* 구글 설문지 임베드: [data-gform] 자리에 config.js의 설문지 주소를 넣어 보여줌 */
(function () {
  'use strict';
  var cfg = window.SITE_CONFIG || {};

  function isFormUrl(u) {
    return typeof u === 'string' && /^https:\/\/docs\.google\.com\/forms\//.test(u);
  }

  function withParam(u, key, val) {
    return u + (u.indexOf('?') === -1 ? '?' : '&') + key + '=' + val;
  }

  /** 홈페이지 주소의 ?track= 값에 맞는 '미리 선택' 주소가 있으면 사용 */
  function applyUrl() {
    var track = new URLSearchParams(location.search).get('track');
    var pre = cfg.APPLY_PREFILL || {};
    if (track && isFormUrl(pre[track])) return pre[track];
    return cfg.APPLY_FORM_URL;
  }

  document.querySelectorAll('[data-gform]').forEach(function (box) {
    var kind = box.getAttribute('data-gform');
    var url = kind === 'apply' ? applyUrl() : kind === 'badge' ? cfg.BADGE_FORM_URL : cfg.INQUIRY_FORM_URL;
    var label = kind === 'apply' ? '수강 신청서' : kind === 'badge' ? '참여 배지 신청서' : '섭외 문의서';
    var frame = box.querySelector('[data-gform-frame]');
    var link = box.querySelector('[data-gform-link]');

    if (!isFormUrl(url)) {
      box.classList.add('is-pending');
      frame.innerHTML = '<p class="gform__pending">' + label + '를 준비 중입니다. 잠시 후 다시 방문해 주세요.</p>';
      if (link) link.parentNode.hidden = true;
      return;
    }

    var iframe = document.createElement('iframe');
    iframe.src = withParam(url, 'embedded', 'true');
    iframe.title = label;
    iframe.loading = 'lazy';
    iframe.setAttribute('frameborder', '0');
    iframe.textContent = '불러오는 중…';
    frame.appendChild(iframe);
    if (link) link.href = url;

    // 제출 후 설문지 안에서 '완료' 화면으로 바뀌면(두 번째 로드) 설문지 맨 위가 보이도록 스크롤
    var loads = 0;
    iframe.addEventListener('load', function () {
      loads += 1;
      if (loads > 1) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
})();
