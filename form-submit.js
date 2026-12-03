/* 섭외 문의·수강 신청 양식 공통 전송 모듈
   양식 데이터를 Apps Script 웹 앱으로 보내고, 웹 앱이 신청자 이메일로 접수 확인 PDF를 발송합니다. */
(function () {
  'use strict';

  var MESSAGES = {
    no_endpoint: '접수 창구를 준비 중입니다. 잠시 후 다시 시도해 주세요.',
    agree: '개인정보 수집·이용에 동의해 주세요.',
    email: '이메일 주소를 다시 확인해 주세요.',
    too_many: '같은 이메일로 짧은 시간에 여러 번 보내셨습니다. 잠시 후 다시 시도해 주세요.',
    quota: '오늘 접수량이 많아 잠시 접수가 어렵습니다. 내일 다시 시도해 주세요.',
    network: '전송 중 문제가 생겼습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.',
    bad_response: '접수 창구가 올바른 응답을 주지 않았습니다. (운영자 확인: Apps Script 웹 앱의 액세스 권한이 "모든 사용자"인지, 주소가 맞는지 확인)',
    server: '접수 처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.'
  };

  function messageFor(code) {
    if (!code) return MESSAGES.server;
    if (code.indexOf('required') === 0) return '필수 항목(*)을 모두 입력해 주세요.';
    return MESSAGES[code] || MESSAGES.server;
  }

  function escapeHtml(v) {
    return String(v).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /** 서버가 알려준 오류 단계·이유를 화면용 문구로 (문제 해결용) */
  function errorDetail(res) {
    if (!res || (!res.stageLabel && !res.detail)) return '';
    var parts = [];
    if (res.stageLabel) parts.push('멈춘 단계: ' + escapeHtml(res.stageLabel));
    if (res.detail) parts.push('이유: ' + escapeHtml(res.detail));
    return '<br><small class="form__detail">' + parts.join(' · ') + '</small>';
  }

  function isEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }

  /** 양식의 필수 칸·이메일 형식 검사. 문제가 있으면 첫 칸에 포커스하고 안내 문구를 돌려줌 */
  function validate(form) {
    var first = null, msg = '';
    form.querySelectorAll('[required]').forEach(function (f) {
      var ok;
      if (f.type === 'checkbox') ok = f.checked;
      else if (f.type === 'radio') ok = !!form.querySelector('input[name="' + f.name + '"]:checked');
      else ok = f.value.trim() !== '';
      if (ok && f.type === 'email') ok = isEmail(f.value.trim());
      f.classList.toggle('is-invalid', !ok);
      if (!ok && !first) {
        first = f;
        msg = f.type === 'checkbox' ? MESSAGES.agree
          : (f.type === 'email' && f.value.trim()) ? MESSAGES.email
          : '필수 항목(*)을 모두 입력해 주세요.';
      }
    });
    if (first) first.focus();
    return msg;
  }

  function collect(form) {
    var data = {};
    new FormData(form).forEach(function (v, k) { data[k] = typeof v === 'string' ? v.trim() : v; });
    var agree = form.querySelector('input[name="agree"]');
    data.agree = !!(agree && agree.checked);
    return data;
  }

  /** type: 'inquiry' | 'apply'. 결과: { ok, receiptNo?, error? } */
  function send(type, data) {
    var endpoint = (window.SITE_CONFIG && window.SITE_CONFIG.FORM_ENDPOINT) || '';
    if (!endpoint) return Promise.resolve({ ok: false, error: 'no_endpoint' });
    data.type = type;
    // Content-Type을 지정하지 않아 text/plain 단순 요청으로 보냄 (Apps Script CORS 우회)
    return fetch(endpoint, { method: 'POST', body: JSON.stringify(data), redirect: 'follow' })
      .then(function (r) {
        return r.text().then(function (t) {
          try { return JSON.parse(t); }
          catch (e) { return { ok: false, error: 'bad_response', detail: 'HTTP ' + r.status + ' · ' + t.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) }; }
        });
      })
      .catch(function (err) { return { ok: false, error: 'network', detail: String(err && err.message || err) }; });
  }

  /** 양식 하나에 전송 동작을 연결 */
  function bind(form, type, opts) {
    opts = opts || {};
    var status = opts.status;
    var button = form.querySelector('button[type="submit"]');
    var label = button ? button.textContent : '';

    function setStatus(msg, kind) {
      if (!status) return;
      status.innerHTML = msg;
      status.classList.toggle('is-error', kind === 'error');
      status.classList.toggle('is-success', kind === 'success');
    }

    form.addEventListener('input', function (e) {
      if (e.target.classList && e.target.classList.contains('is-invalid')) e.target.classList.remove('is-invalid');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var invalid = validate(form);
      if (invalid) { setStatus(invalid, 'error'); return; }

      var data = collect(form);
      if (button) { button.disabled = true; button.textContent = '보내는 중…'; }
      setStatus('접수하는 중입니다. 잠시만 기다려 주세요.');

      send(type, data).then(function (res) {
        if (button) { button.disabled = false; button.textContent = label; }
        if (res && res.ok) {
          var email = String(data.email || '').replace(/[<>&"]/g, '');
          setStatus('접수되었습니다' + (res.receiptNo ? ' (접수번호 <b>' + res.receiptNo.replace(/[^\w-]/g, '') + '</b>)' : '') +
            '.<br><b>' + email + '</b> 주소로 접수 확인서(PDF)를 보냈습니다. 메일이 보이지 않으면 스팸함도 확인해 주세요.', 'success');
          form.reset();
          if (opts.onSuccess) opts.onSuccess(res);
        } else {
          setStatus(messageFor(res && res.error) + errorDetail(res), 'error');
        }
      });
    });
  }

  window.SiteForm = { bind: bind, send: send };
})();
