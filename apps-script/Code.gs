/**
 * 이창연 홈페이지 — 섭외 문의·수강 신청 접수 확인 PDF 메일 발송
 *
 * 홈페이지 양식이 이 웹 앱으로 신청 내용을 보내면,
 *  1) 유형별 디자인의 접수 확인 PDF를 만들고
 *  2) 신청자가 적은 이메일로 PDF를 첨부해 보냅니다.
 *  3) NOTIFY_OWNER가 true면 이 스크립트 소유자(운영자)에게 숨은참조로 사본이 갑니다.
 *
 * 설치 방법은 같은 폴더의 SETUP.md를 보세요.
 */

var CONFIG = {
  SENDER_NAME: '이창연 | 연결LAB',
  SITE_URL: 'https://lee-changyeon.github.io',
  NOTIFY_OWNER: true,          // 운영자에게 숨은참조(BCC)로 사본 보내기
  MAX_PER_EMAIL_PER_HOUR: 3,   // 같은 이메일로 1시간에 보낼 수 있는 최대 건수
  MAX_PER_DAY: 80,             // 하루 전체 최대 발송 건수 (Gmail 일반 계정 한도 100건)
  TIMEZONE: 'Asia/Seoul',
  SHOW_ERROR_DETAIL: true      // 오류가 나면 어느 단계에서 무슨 이유로 멈췄는지 양식 화면에 표시 (문제 해결 후 false 권장)
};

var STAGE_LABELS = {
  read: '요청 읽기', limit: '발송 한도 확인', pdf: 'PDF 만들기', mail: '메일 보내기'
};

var LIMITS = { short: 60, mid: 120, long: 2000 };

var FIELDS = {
  inquiry: {
    required: ['name', 'org', 'email', 'message'],
    labels: [
      ['name', '이름'], ['org', '소속'], ['email', '이메일'], ['phone', '전화번호'],
      ['inquiryType', '문의 유형'], ['date', '희망 일정'], ['people', '예상 인원'], ['message', '문의 내용']
    ]
  },
  apply: {
    required: ['name', 'email', 'phone', 'org', 'track', 'motivation'],
    labels: [
      ['name', '이름'], ['email', '이메일'], ['phone', '전화번호'], ['org', '소속·직무'],
      ['trackLabel', '신청 과정'], ['experience', '진행 경험'],
      ['motivation', '수강 동기'], ['expectation', '기대하는 점']
    ]
  }
};

var TRACKS = {
  field: '현장 실무자 과정 (팀장·실무자)',
  education: '교육 현장 과정 (강사·교육/행사 기획자)',
  community: '공동체 과정 (조직·지역 공동체 리더)',
  undecided: '아직 정하지 않음 (상담 후 결정)'
};
var TRACKS_SHORT = { field: '현장 실무자 과정', education: '교육 현장 과정', community: '공동체 과정', undecided: '상담 후 결정' };

/* ---------------- 진입점 ---------------- */

function doGet() {
  return json_({ ok: true, service: 'lee-changyeon forms' });
}

function doPost(e) {
  var stage = 'read';
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // 봇 차단용 숨은 칸에 값이 있으면 보내지 않고 성공처럼 응답
    if (data.website) return json_({ ok: true });

    var type = data.type;
    if (type !== 'inquiry' && type !== 'apply') return json_({ ok: false, error: 'bad_type' });

    var clean = sanitize_(type, data);
    var invalid = validate_(type, clean);
    if (invalid) return json_({ ok: false, error: invalid });

    stage = 'limit';
    var limited = rateLimit_(clean.email);
    if (limited) return json_({ ok: false, error: limited });

    var now = new Date();
    clean.receiptNo = receiptNo_(type, now);
    clean.submittedAt = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy.MM.dd HH:mm');

    stage = 'pdf';
    var pdf = buildPdf_(type, clean);
    stage = 'mail';
    var mail = mailBody_(type, clean);
    var options = { name: CONFIG.SENDER_NAME, attachments: [pdf], htmlBody: mail.html };
    var owner = Session.getEffectiveUser().getEmail();
    if (owner) {
      options.replyTo = owner;
      if (CONFIG.NOTIFY_OWNER) options.bcc = owner;
    }
    MailApp.sendEmail(clean.email, mail.subject, mail.text, options);

    return json_({ ok: true, receiptNo: clean.receiptNo });
  } catch (err) {
    console.error('[' + stage + '] ' + (err && err.stack ? err.stack : err));
    var res = { ok: false, error: 'server', stage: stage, stageLabel: STAGE_LABELS[stage] || stage };
    if (CONFIG.SHOW_ERROR_DETAIL) res.detail = String(err && err.message ? err.message : err).slice(0, 300);
    return json_(res);
  }
}

/* ---------------- 입력 정리·검증 ---------------- */

function sanitize_(type, d) {
  function s(v, max) {
    return String(v == null ? '' : v)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, max);
  }
  var c = {
    type: type,
    agree: d.agree === true || d.agree === 'true' || d.agree === 'on',
    name: s(d.name, LIMITS.short),
    org: s(d.org, LIMITS.mid),
    email: s(d.email, LIMITS.mid).toLowerCase(),
    phone: s(d.phone, LIMITS.short)
  };
  if (type === 'inquiry') {
    c.inquiryType = s(d.inquiryType, LIMITS.short);
    c.date = s(d.date, LIMITS.short);
    c.people = s(d.people, LIMITS.short);
    c.message = s(d.message, LIMITS.long);
  } else {
    c.track = TRACKS.hasOwnProperty(d.track) ? d.track : '';
    c.trackLabel = c.track ? TRACKS[c.track] : '';
    c.trackShort = c.track ? TRACKS_SHORT[c.track] : '';
    c.experience = s(d.experience, LIMITS.short);
    c.motivation = s(d.motivation, LIMITS.long);
    c.expectation = s(d.expectation, LIMITS.long);
  }
  return c;
}

function validate_(type, c) {
  if (!c.agree) return 'agree';
  var req = FIELDS[type].required;
  for (var i = 0; i < req.length; i++) if (!c[req[i]]) return 'required:' + req[i];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) return 'email';
  return '';
}

function rateLimit_(email) {
  var cache = CacheService.getScriptCache();
  if (MailApp.getRemainingDailyQuota() < 2) return 'quota';
  var dayKey = 'd:' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyyMMdd');
  var day = Number(cache.get(dayKey) || 0);
  if (day >= CONFIG.MAX_PER_DAY) return 'quota';
  var mailKey = 'e:' + Utilities.base64EncodeWebSafe(email);
  var count = Number(cache.get(mailKey) || 0);
  if (count >= CONFIG.MAX_PER_EMAIL_PER_HOUR) return 'too_many';
  cache.put(mailKey, String(count + 1), 3600);
  cache.put(dayKey, String(day + 1), 21600);
  return '';
}

function receiptNo_(type, now) {
  var prefix = type === 'inquiry' ? 'INQ' : 'APP';
  var stamp = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyMMdd-HHmm');
  var rand = Math.floor(Math.random() * 900 + 100);
  return prefix + '-' + stamp + '-' + rand;
}

/* ---------------- PDF ---------------- */

function buildPdf_(type, c) {
  var html = type === 'inquiry' ? inquiryHtml_(c) : applyHtml_(c);
  var name = (type === 'inquiry' ? '섭외문의_접수확인서_' : '수강신청_접수증_') + c.receiptNo + '.pdf';
  return Utilities.newBlob(html, MimeType.HTML, 'receipt.html').getAs(MimeType.PDF).setName(name);
}

function esc_(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
    .replace(/\n/g, '<br>');
}

function rows_(type, c, labelColor, lineColor) {
  return FIELDS[type].labels.map(function (pair) {
    var v = c[pair[0]];
    return '<tr>' +
      '<th style="width:110px;white-space:nowrap;text-align:left;vertical-align:top;padding:9px 12px;font-size:11pt;color:' + labelColor + ';border-bottom:1px solid ' + lineColor + ';">' + pair[1] + '</th>' +
      '<td style="padding:9px 12px;font-size:11pt;color:#1d2433;border-bottom:1px solid ' + lineColor + ';line-height:1.6;">' + (v ? esc_(v) : '<span style="color:#9aa1ad;">-</span>') + '</td>' +
      '</tr>';
  }).join('');
}

var FONT_ = "font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif;";

/** 섭외 문의 접수 확인서 — 네이비 머리띠, 공문서형 */
function inquiryHtml_(c) {
  return '<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:16mm 16mm 18mm;}</style></head>' +
  '<body style="margin:0;' + FONT_ + 'color:#1d2433;">' +
  '<table width="100%" cellspacing="0" cellpadding="0" style="background:#1f2a44;">' +
    '<tr><td style="padding:26px 28px;">' +
      '<div style="font-size:9pt;font-weight:bold;letter-spacing:3px;color:#ff8a75;">INQUIRY RECEIPT</div>' +
      '<div style="font-size:21pt;font-weight:bold;color:#ffffff;margin-top:6px;">섭외 문의 접수 확인서</div>' +
    '</td>' +
    '<td style="padding:26px 28px;text-align:right;vertical-align:bottom;color:#c9cfdb;font-size:9.5pt;line-height:1.7;">' +
      '접수번호 <b style="color:#ffffff;">' + esc_(c.receiptNo) + '</b><br>접수일시 ' + esc_(c.submittedAt) +
    '</td></tr>' +
  '</table>' +
  '<table width="100%" cellspacing="0" cellpadding="0"><tr><td style="height:5px;background:#e8573f;"></td></tr></table>' +

  '<p style="font-size:12.5pt;line-height:1.8;margin:28px 0 6px;"><b>' + esc_(c.name) + '</b>님, 안녕하세요.<br>' +
  '보내 주신 섭외 문의가 아래 내용으로 정상 접수되었습니다.</p>' +
  '<p style="font-size:10.5pt;color:#5d6677;margin:0 0 22px;">내용을 확인한 뒤 입력하신 연락처로 회신드리겠습니다.</p>' +

  '<div style="font-size:10pt;font-weight:bold;color:#e8573f;letter-spacing:2px;margin-bottom:6px;">문의 내용</div>' +
  '<table width="100%" cellspacing="0" cellpadding="0" style="border-top:2px solid #1f2a44;">' + rows_('inquiry', c, '#1f2a44', '#e3ddd2') + '</table>' +

  '<div style="font-size:10pt;font-weight:bold;color:#e8573f;letter-spacing:2px;margin:28px 0 10px;">진행 순서</div>' +
  '<table width="100%" cellspacing="6" cellpadding="0"><tr>' +
    step_('01', '내용 확인', '목적·일정·인원을 확인합니다', '#1f2a44') +
    step_('02', '진행안 제안', '규모와 목적에 맞는 진행 방식을 제안합니다', '#1f2a44') +
    step_('03', '일정 확정', '협의를 거쳐 일정과 세부 사항을 정합니다', '#1f2a44') +
  '</tr></table>' +

  footer_('본 문서는 문의 접수를 확인하는 안내문이며, 계약이나 일정 확정을 뜻하지 않습니다.') +
  '</body></html>';
}

/** 수강 신청 접수증 — 아이보리 바탕, 티켓형 */
function applyHtml_(c) {
  return '<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:16mm 16mm 18mm;}</style></head>' +
  '<body style="margin:0;' + FONT_ + 'color:#1d2433;">' +
  '<table width="100%" cellspacing="0" cellpadding="0" style="background:#faf7f2;border-top:8px solid #e8573f;">' +
    '<tr><td style="padding:26px 28px 8px;">' +
      '<div style="font-size:9pt;font-weight:bold;letter-spacing:3px;color:#e8573f;">COURSE APPLICATION</div>' +
      '<div style="font-size:21pt;font-weight:bold;color:#1f2a44;margin-top:6px;">퍼실리테이션 강좌 수강 신청 접수증</div>' +
      '<div style="font-size:10.5pt;color:#5d6677;margin-top:6px;">서로 다른 생각이 한 방향을 찾도록 — 연결LAB 퍼실리테이션 강좌</div>' +
    '</td></tr>' +
    '<tr><td style="padding:16px 28px 26px;">' +
      '<table width="100%" cellspacing="0" cellpadding="0" style="background:#ffffff;border:2px dashed #e8573f;">' +
        '<tr>' +
          ticket_('접수번호', c.receiptNo) +
          ticket_('신청 과정', c.trackShort) +
          ticket_('신청일시', c.submittedAt) +
        '</tr>' +
      '</table>' +
    '</td></tr>' +
  '</table>' +

  '<p style="font-size:12.5pt;line-height:1.8;margin:22px 0 16px;"><b>' + esc_(c.name) + '</b>님, 수강 신청해 주셔서 감사합니다.<br>' +
  '접수 후 입력하신 연락처로 <b style="color:#e8573f;">수강 확정과 세부 일정</b>을 안내해 드립니다.</p>' +

  '<div style="font-size:10pt;font-weight:bold;color:#e8573f;letter-spacing:2px;margin-bottom:6px;">신청 내용</div>' +
  '<table width="100%" cellspacing="0" cellpadding="0" style="border-top:2px solid #e8573f;background:#ffffff;">' + rows_('apply', c, '#c8432d', '#efe8dc') + '</table>' +

  '<div style="font-size:10pt;font-weight:bold;color:#e8573f;letter-spacing:2px;margin:22px 0 8px;">이렇게 배웁니다 · 4단계</div>' +
  '<table width="100%" cellspacing="6" cellpadding="0"><tr>' +
    step_('STEP 1', '역할과 기본 원리', '참여를 이끄는 진행자의 원리', '#e8573f') +
    step_('STEP 2', '질문 설계', '목적에 맞는 질문과 대화 흐름', '#e8573f') +
    step_('STEP 3', '발산·수렴 도구', '의견을 꺼내고 모으는 도구', '#e8573f') +
    step_('STEP 4', '워크숍 실습', '직접 진행하고 결과 정리', '#e8573f') +
  '</tr></table>' +

  footer_('본 문서는 수강 신청 접수를 확인하는 안내문이며, 수강 확정은 별도 안내로 이루어집니다.') +
  '</body></html>';
}

function step_(no, title, desc, color) {
  return '<td style="vertical-align:top;background:#f2ede4;padding:14px 14px;width:25%;">' +
    '<div style="font-size:8.5pt;font-weight:bold;color:' + color + ';letter-spacing:1px;">' + no + '</div>' +
    '<div style="font-size:11pt;font-weight:bold;margin:4px 0 4px;">' + title + '</div>' +
    '<div style="font-size:9pt;color:#5d6677;line-height:1.5;">' + desc + '</div></td>';
}

function ticket_(label, value) {
  return '<td style="padding:14px 18px;vertical-align:top;">' +
    '<div style="font-size:8.5pt;color:#5d6677;">' + label + '</div>' +
    '<div style="font-size:11.5pt;font-weight:bold;color:#1f2a44;margin-top:4px;white-space:nowrap;">' + (value ? esc_(value) : '-') + '</div></td>';
}

function footer_(note) {
  return '<table width="100%" cellspacing="0" cellpadding="0" style="margin-top:26px;border-top:1px solid #e3ddd2;">' +
    '<tr><td style="padding-top:14px;font-size:9pt;color:#5d6677;line-height:1.7;">' +
      '<b style="color:#1f2a44;">이창연</b> · 원탁토론 전문 퍼실리테이터 · 이창연의 연결LAB (사람 × AI × 실행)<br>' +
      esc_(CONFIG.SITE_URL) + '<br>' +
      '<span style="color:#9aa1ad;">' + note + '</span>' +
    '</td></tr></table>';
}

/* ---------------- 메일 본문 ---------------- */

function mailBody_(type, c) {
  var isInq = type === 'inquiry';
  var subject = isInq
    ? '[이창연] 섭외 문의가 접수되었습니다 (' + c.receiptNo + ')'
    : '[이창연] 퍼실리테이션 강좌 수강 신청이 접수되었습니다 (' + c.receiptNo + ')';
  var lead = isInq
    ? '보내 주신 섭외 문의가 정상적으로 접수되었습니다. 내용을 확인한 뒤 입력하신 연락처로 회신드리겠습니다.'
    : '수강 신청이 정상적으로 접수되었습니다. 입력하신 연락처로 수강 확정과 세부 일정을 안내해 드립니다.';
  var text = c.name + '님, 안녕하세요.\n\n' + lead +
    '\n\n접수번호: ' + c.receiptNo + '\n접수 내용은 첨부한 PDF에서 확인하실 수 있습니다.\n\n이창연 드림\n' + CONFIG.SITE_URL;
  var html = '<div style="' + FONT_ + 'font-size:15px;line-height:1.8;color:#1d2433;max-width:560px;">' +
    '<p><b>' + esc_(c.name) + '</b>님, 안녕하세요.</p>' +
    '<p>' + lead + '</p>' +
    '<p style="padding:12px 16px;background:#faf7f2;border-left:4px solid #e8573f;">접수번호 <b>' + esc_(c.receiptNo) + '</b><br>' +
    '접수 내용은 첨부한 PDF에서 확인하실 수 있습니다.</p>' +
    '<p>이창연 드림<br><a href="' + CONFIG.SITE_URL + '" style="color:#c8432d;">' + CONFIG.SITE_URL + '</a></p>' +
    '<p style="font-size:12px;color:#9aa1ad;">본인이 신청하지 않았다면 이 메일을 무시하셔도 됩니다.</p>' +
    '</div>';
  return { subject: subject, text: text, html: html };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- 문제 점검용 (메일을 보내지 않음) ----------------
   Apps Script 편집기에서 diagnose 함수를 실행하면,
   권한·발송 한도·캐시·PDF 만들기를 단계별로 점검하고 결과를 실행 로그에 보여줍니다. */
function diagnose() {
  var steps = [
    ['계정 확인', function () { return Session.getEffectiveUser().getEmail() || '(이메일을 읽을 수 없음)'; }],
    ['메일 권한·남은 발송 한도', function () { return '오늘 남은 발송 가능 건수: ' + MailApp.getRemainingDailyQuota(); }],
    ['캐시(발송 제한 기록)', function () { CacheService.getScriptCache().put('diag', '1', 60); return '정상'; }],
    ['섭외 문의 PDF 만들기', function () { return diagPdf_('inquiry'); }],
    ['수강 신청 PDF 만들기', function () { return diagPdf_('apply'); }]
  ];
  steps.forEach(function (s) {
    try { console.log('✅ ' + s[0] + ' — ' + s[1]()); }
    catch (err) { console.log('❌ ' + s[0] + ' — ' + (err && err.message ? err.message : err)); }
  });
}

function diagPdf_(type) {
  var c = sanitize_(type, {
    agree: true, name: '점검', org: '점검', email: 'check@example.com', phone: '010',
    inquiryType: '점검', message: '점검', track: 'field', motivation: '점검'
  });
  c.receiptNo = receiptNo_(type, new Date());
  c.submittedAt = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy.MM.dd HH:mm');
  var pdf = buildPdf_(type, c);
  return pdf.getName() + ' (' + Math.round(pdf.getBytes().length / 1024) + 'KB)';
}

/* ---------------- 설치 후 시험용 ----------------
   Apps Script 편집기에서 testSend 함수를 실행하면,
   스크립트 소유자 이메일로 두 종류의 PDF 메일이 시험 발송됩니다. */
function testSend() {
  var me = Session.getEffectiveUser().getEmail();
  var base = { website: '', agree: true, name: '테스트', email: me, phone: '010-0000-0000' };
  var inq = Object.assign({}, base, { type: 'inquiry', org: '테스트 기관', inquiryType: '원탁토론·시민참여 토론', date: '2027년 3월 중', people: '40명', message: '시험 발송입니다.' });
  var app = Object.assign({}, base, { type: 'apply', org: '테스트 소속 · 팀장', track: 'field', experience: '조금 있음', motivation: '시험 발송입니다.', expectation: '' });
  [inq, app].forEach(function (d) {
    var res = doPost({ postData: { contents: JSON.stringify(d) } });
    console.log(res.getContent());
  });
}
