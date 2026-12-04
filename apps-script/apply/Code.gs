/**
 * 수강 신청 — 구글 설문지 응답 시트용 Apps Script
 *
 * 붙여 넣는 곳: "수강 신청 응답" 스프레드시트 → 확장 프로그램 → Apps Script
 *
 * 1) setup() 한 번 실행
 *    - 수강 신청 설문지를 만들고 이 스프레드시트를 응답 시트로 연결
 *    - 설문지 제출 트리거(onFormSubmit) 설치
 *    - 홈페이지에 넣을 설문지 주소와 과정별 미리 선택 주소를 실행 로그에 출력
 * 2) 이후 설문지가 제출될 때마다
 *    - 응답자 이메일로 "수강 신청 접수증" PDF 발송 (운영자에게 숨은참조 사본)
 *    - 응답 시트 오른쪽 칸에 접수번호·발송 상태·처리 시각 기록 (오류도 여기에 기록)
 *    - '발송 이력' 시트에 처리할 때마다 한 줄씩 기록 (자동 제출·수동 재발송·오류 모두)
 */

var CONFIG = {
  FORM_TITLE: '퍼실리테이션 강좌 수강 신청',
  FORM_DESCRIPTION: '서로 다른 생각이 한 방향을 찾도록 — 연결LAB 퍼실리테이션 강좌 (4단계: 역할과 기본 원리 → 질문 설계 → 발산·수렴 도구 → 워크숍 실습)\n신청서를 보내 주시면 입력하신 이메일로 수강 신청 접수증(PDF)이 발송되고, 이후 수강 확정과 세부 일정을 안내해 드립니다.',
  CONFIRMATION: '수강 신청이 접수되었습니다. 입력하신 이메일로 수강 신청 접수증(PDF)을 보냈습니다. 메일이 보이지 않으면 스팸함도 확인해 주세요.',
  SENDER_NAME: '연결LAB',
  SITE_URL: 'https://lee-changyeon.github.io',
  NOTIFY_OWNER: true,          // 운영자(이 스크립트 소유자)에게 숨은참조로 사본 보내기
  MAX_PER_EMAIL_PER_HOUR: 3,   // 같은 이메일로 1시간 최대 발송 건수
  TIMEZONE: 'Asia/Seoul'
};

/** 과정 선택지: 설문지에 보이는 문구 ↔ 홈페이지 과정 코드 ↔ 접수증 티켓용 짧은 이름 */
var TRACKS = [
  { code: 'field', label: '현장 실무자 과정 (팀장·실무자)', short: '현장 실무자 과정' },
  { code: 'education', label: '교육 현장 과정 (강사·교육/행사 기획자)', short: '교육 현장 과정' },
  { code: 'community', label: '공동체 과정 (조직·지역 공동체 리더)', short: '공동체 과정' },
  { code: 'undecided', label: '아직 정하지 않음 (상담 후 결정)', short: '상담 후 결정' }
];

/** 설문지 질문 = 응답 시트 열 제목. 제목을 바꾸면 스크립트도 같이 바꿔야 합니다. */
var QUESTIONS = [
  { key: 'track', title: '신청 과정', type: 'choice', required: true, choices: TRACKS.map(function (t) { return t.label; }) },
  { key: 'name', title: '이름', type: 'text', required: true },
  { key: 'phone', title: '전화번호', type: 'text', required: true, help: '예) 010-1234-5678' },
  { key: 'email', title: '이메일', type: 'email', required: true, help: '수강 신청 접수증(PDF)을 받을 주소' },
  { key: 'org', title: '소속·직무', type: 'text', required: true, help: '예) ○○재단 · 교육팀 매니저' },
  { key: 'experience', title: '퍼실리테이션 진행 경험', type: 'choice', choices: ['처음입니다', '조금 있음', '자주 진행함'] },
  { key: 'motivation', title: '수강 동기', type: 'paragraph', required: true, help: '지금 어떤 자리에서, 어떤 고민으로 신청하시는지 적어 주세요.' },
  { key: 'expectation', title: '강좌에 기대하는 점', type: 'paragraph' },
  { key: 'agree', title: '개인정보 수집·이용 동의', type: 'agree', required: true,
    help: '수강 안내와 접수증 발송을 위해 이름·전화번호·이메일·소속을 수집·이용합니다.' }
];

/** PDF에 표시할 항목 (순서대로) */
var PDF_ROWS = ['name', 'email', 'phone', 'org', 'track', 'experience', 'motivation', 'expectation'];
var RECEIPT_PREFIX = 'APP';
var STATUS_HEADERS = ['접수번호', '발송 상태', '처리 시각'];
/** 처리할 때마다 한 줄씩 쌓이는 기록 시트 */
var HISTORY_SHEET = '발송 이력';
var HISTORY_HEADERS = ['처리 시각', '처리 방식', '응답 행', '접수번호', '이름', '이메일', '결과', '상세', 'PDF', '운영자 사본'];
/* =========================================================
   설치
   ========================================================= */

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var props = PropertiesService.getScriptProperties();
  var form;
  var formId = props.getProperty('FORM_ID');
  if (formId) {
    try { form = FormApp.openById(formId); } catch (e) { form = null; }
  }
  if (!form) {
    form = FormApp.create(CONFIG.FORM_TITLE);
    buildForm_(form);
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
    props.setProperty('FORM_ID', form.getId());
    console.log('✅ 설문지를 만들고 이 스프레드시트를 응답 시트로 연결했습니다.');
  } else {
    console.log('ℹ️ 이미 만든 설문지가 있어 그대로 사용합니다.');
  }
  ensureTrigger_(ss);
  historySheet_(ss);
  console.log('✅ "' + HISTORY_SHEET + '" 시트를 준비했습니다.');
  SpreadsheetApp.flush();
  logLinks_(form);
}

function buildForm_(form) {
  form.setDescription(CONFIG.FORM_DESCRIPTION)
    .setConfirmationMessage(CONFIG.CONFIRMATION)
    .setCollectEmail(false)
    .setAllowResponseEdits(false)
    .setShowLinkToRespondAgain(false)
    .setProgressBar(false);
  QUESTIONS.forEach(function (q) {
    var item;
    if (q.type === 'text' || q.type === 'email') {
      item = form.addTextItem().setTitle(q.title);
      if (q.type === 'email') {
        item.setValidation(FormApp.createTextValidation().requireTextIsEmail()
          .setHelpText('이메일 주소 형식으로 입력해 주세요.').build());
      }
    } else if (q.type === 'paragraph') {
      item = form.addParagraphTextItem().setTitle(q.title);
    } else if (q.type === 'choice') {
      item = form.addMultipleChoiceItem().setTitle(q.title).setChoiceValues(q.choices);
    } else if (q.type === 'agree') {
      item = form.addCheckboxItem().setTitle(q.title).setChoiceValues(['동의합니다']);
    }
    if (q.help) item.setHelpText(q.help);
    if (q.required) item.setRequired(true);
  });
}

function ensureTrigger_(ss) {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'onFormSubmit';
  });
  if (!exists) {
    ScriptApp.newTrigger('onFormSubmit').forSpreadsheet(ss).onFormSubmit().create();
    console.log('✅ 설문지 제출 트리거를 설치했습니다.');
  } else {
    console.log('ℹ️ 제출 트리거가 이미 있습니다.');
  }
}

/** 홈페이지 config.js에 넣을 주소 출력 */
function formLinks() {
  var id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  if (!id) { console.log('❌ 아직 setup()을 실행하지 않았습니다.'); return; }
  logLinks_(FormApp.openById(id));
}

function logLinks_(form) {
  console.log('설문지 편집 주소: ' + form.getEditUrl());
  console.log('응답 주소(공유용): ' + form.getPublishedUrl());
  var item = form.getItems(FormApp.ItemType.MULTIPLE_CHOICE).filter(function (i) { return i.getTitle() === '신청 과정'; })[0];
  var prefill = {};
  if (item) {
    var mc = item.asMultipleChoiceItem();
    TRACKS.forEach(function (t) {
      prefill[t.code] = form.createResponse().withItemResponse(mc.createResponse(t.label)).toPrefilledUrl();
    });
  }
  console.log('▼ 아래 두 줄을 홈페이지 config.js에 넣어 주세요 (또는 Claude에게 전달)');
  console.log("APPLY_FORM_URL: '" + form.getPublishedUrl() + "',");
  console.log('APPLY_PREFILL: ' + JSON.stringify(prefill));
}

/* =========================================================
   제출 처리
   ========================================================= */

/** 설문지 제출 트리거가 호출 */
function onFormSubmit(e) {
  var sheet = e && e.range ? e.range.getSheet() : responseSheet_();
  var row = e && e.range ? e.range.getRow() : sheet.getLastRow();
  processRow_(sheet, row, '자동 (설문지 제출)');
}

/** 응답 시트의 한 줄을 처리 (재발송에도 사용). via: 처리 방식 — '발송 이력'에 기록 */
function processRow_(sheet, row, via) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var stage = '읽기';
  var c = null;
  var log = { via: via || '수동 재처리', row: row, pdfName: '', ownerCopy: '' };
  var cols = ensureStatusHeaders_(sheet);

  // 응답 시트 상태 칸 + '발송 이력' 시트에 함께 기록
  function finish(receiptNo, status, result) {
    writeStatus_(sheet, row, cols, receiptNo, status);
    log.receiptNo = receiptNo; log.status = status; log.result = result;
    logHistory_(sheet.getParent(), c, log);
  }

  try {
    c = readRow_(sheet, row);

    stage = '검사';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) { finish('', '발송 안 함: 이메일 형식 오류', '발송 안 함'); return; }
    if (!c.agree) { finish('', '발송 안 함: 개인정보 동의 없음', '발송 안 함'); return; }

    stage = '발송 한도';
    var limited = rateLimit_(c.email);
    if (limited) { finish('', '발송 안 함: ' + limited, '발송 제한'); return; }

    var now = new Date();
    c.receiptNo = c.receiptNo || receiptNo_(now);
    c.submittedAt = Utilities.formatDate(c.timestamp || now, CONFIG.TIMEZONE, 'yyyy.MM.dd HH:mm');

    stage = 'PDF 만들기';
    var pdf = null, pdfError = '';
    try { pdf = buildPdf_(c); } catch (err) { pdfError = msg_(err); console.error('[PDF] ' + pdfError); }

    stage = '메일 보내기';
    var sent = sendMail_(c, pdf);
    log.pdfName = pdf ? pdf.getName() : '없음 (PDF 오류: ' + pdfError + ')';
    log.ownerCopy = sent && sent.ownerCopy ? '보냄' : '안 보냄';

    finish(c.receiptNo,
      pdf ? '발송 완료' : '발송 완료 (PDF 없이 · PDF 오류: ' + pdfError + ')',
      pdf ? '발송 완료' : '발송 완료 (PDF 없이)');
  } catch (err) {
    console.error('[' + stage + '] ' + (err && err.stack ? err.stack : err));
    try { finish('', '오류 [' + stage + ']: ' + msg_(err), '오류'); } catch (e2) { console.error(e2); }
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- 발송 이력 시트 ---------------- */

function historySheet_(ss) {
  var sh = ss.getSheetByName(HISTORY_SHEET);
  if (!sh) {
    sh = ss.insertSheet(HISTORY_SHEET);
    sh.appendRow(HISTORY_HEADERS);
    sh.getRange(1, 1, 1, HISTORY_HEADERS.length).setFontWeight('bold').setBackground('#1f2a44').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** 처리 1건을 '발송 이력' 시트 맨 아래에 추가 (기록 실패가 발송을 막지 않도록 오류는 삼킴) */
function logHistory_(ss, c, log) {
  try {
    historySheet_(ss).appendRow([
      Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy.MM.dd HH:mm:ss'),
      log.via,
      log.row,
      log.receiptNo || '',
      c ? c.name : '',
      c ? c.email : '',
      log.result || '',
      log.status || '',
      log.pdfName || '',
      log.ownerCopy || ''
    ]);
  } catch (err) {
    console.error('[발송 이력 기록] ' + msg_(err));
  }
}
function readRow_(sheet, row) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var values = sheet.getRange(row, 1, 1, lastCol).getValues()[0];
  var byTitle = {};
  headers.forEach(function (h, i) { byTitle[String(h).trim()] = values[i]; });
  var c = { timestamp: values[0] instanceof Date ? values[0] : null, receiptNo: byTitle['접수번호'] || '' };
  QUESTIONS.forEach(function (q) {
    var v = byTitle[q.title];
    c[q.key] = String(v == null ? '' : v).trim().slice(0, 2000);
  });
  c.email = c.email.toLowerCase();
  c.agree = c.agree.indexOf('동의') !== -1;
  return c;
}

function ensureStatusHeaders_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var cols = {};
  STATUS_HEADERS.forEach(function (h) {
    var idx = headers.indexOf(h);
    if (idx === -1) {
      lastCol += 1;
      sheet.getRange(1, lastCol).setValue(h).setFontWeight('bold').setBackground('#fde6e0');
      headers.push(h);
      idx = lastCol - 1;
    }
    cols[h] = idx + 1;
  });
  return cols;
}

function writeStatus_(sheet, row, cols, receiptNo, status) {
  if (receiptNo) sheet.getRange(row, cols['접수번호']).setValue(receiptNo);
  sheet.getRange(row, cols['발송 상태']).setValue(status);
  sheet.getRange(row, cols['처리 시각']).setValue(Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy.MM.dd HH:mm:ss'));
}

function responseSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets().filter(function (s) { return s.getFormUrl && s.getFormUrl(); });
  return sheets[0] || ss.getSheets()[0];
}

function rateLimit_(email) {
  if (MailApp.getRemainingDailyQuota() < 2) return '오늘 메일 발송 한도 초과';
  var cache = CacheService.getScriptCache();
  var key = 'e:' + Utilities.base64EncodeWebSafe(email);
  var count = Number(cache.get(key) || 0);
  if (count >= CONFIG.MAX_PER_EMAIL_PER_HOUR) return '같은 이메일 1시간 ' + CONFIG.MAX_PER_EMAIL_PER_HOUR + '건 초과';
  cache.put(key, String(count + 1), 3600);
  return '';
}

function receiptNo_(now) {
  return RECEIPT_PREFIX + '-' + Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyMMdd-HHmm') + '-' + Math.floor(Math.random() * 900 + 100);
}

function msg_(err) { return String(err && err.message ? err.message : err).slice(0, 200); }

/* =========================================================
   메일
   ========================================================= */

function sendMail_(c, pdf) {
  var subject = '퍼실리테이션 강좌 수강 신청이 접수되었습니다 (' + c.receiptNo + ')';
  var lead = '수강 신청이 정상적으로 접수되었습니다. 입력하신 연락처로 수강 확정과 세부 일정을 안내해 드립니다.';
  var attach = pdf ? '접수 내용은 첨부한 PDF에서 확인하실 수 있습니다.' : '접수 내용은 아래와 같습니다.';
  var summary = PDF_ROWS.map(function (k) { return label_(k) + ': ' + (c[k] || '-'); }).join('\n');
  var text = c.name + '님, 안녕하세요.\n\n' + lead + '\n\n접수번호: ' + c.receiptNo + '\n' + attach +
    (pdf ? '' : '\n\n' + summary) + '\n\n' + CONFIG.SITE_URL;
  var html = '<div style="' + FONT_ + 'font-size:15px;line-height:1.8;color:#1d2433;max-width:560px;">' +
    '<p><b>' + esc_(c.name) + '</b>님, 안녕하세요.</p><p>' + lead + '</p>' +
    '<p style="padding:12px 16px;background:#faf7f2;border-left:4px solid #e8573f;">접수번호 <b>' + esc_(c.receiptNo) + '</b><br>' + attach + '</p>' +
    (pdf ? '' : '<p style="font-size:14px;color:#5d6677;">' + esc_(summary) + '</p>') +
    '<p><a href="' + CONFIG.SITE_URL + '" style="color:#c8432d;">' + CONFIG.SITE_URL + '</a></p>' +
    '<p style="font-size:12px;color:#9aa1ad;">본인이 신청하지 않았다면 이 메일을 무시하셔도 됩니다.</p></div>';
  var options = { name: CONFIG.SENDER_NAME, htmlBody: html };
  if (pdf) options.attachments = [pdf];
  var owner = Session.getEffectiveUser().getEmail();
  if (owner) {
    options.replyTo = owner;
    if (CONFIG.NOTIFY_OWNER) options.bcc = owner;
  }
  MailApp.sendEmail(c.email, subject, text, options);
  return { ownerCopy: !!options.bcc };
}

/* =========================================================
   PDF — 수강 신청 접수증 (아이보리 바탕, 코랄 점선 티켓형)
   ========================================================= */

var FONT_ = "font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif;";

function buildPdf_(c) {
  var name = '수강신청_접수증_' + c.receiptNo + '.pdf';
  return Utilities.newBlob(receiptHtml_(c), MimeType.HTML, 'receipt.html').getAs(MimeType.PDF).setName(name);
}

function trackShort_(label) {
  for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i].label === label) return TRACKS[i].short;
  return label;
}

function receiptHtml_(c) {
  return '<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:16mm 16mm 18mm;}</style></head>' +
  '<body style="margin:0;' + FONT_ + 'color:#1d2433;">' +
  // 주의: Apps Script의 HTML→PDF 변환은 배경색을 지우고 흰 글자를 회색으로 바꿈 → 테두리 선과 글자색으로만 꾸밈
  '<table width="100%" cellspacing="0" cellpadding="0" style="border-top:8px solid #e8573f;border-bottom:1px solid #efe8dc;">' +
    '<tr><td style="padding:22px 4px 8px;">' +
      '<div style="font-size:9pt;font-weight:bold;letter-spacing:3px;color:#e8573f;">COURSE APPLICATION</div>' +
      '<div style="font-size:21pt;font-weight:bold;color:#1f2a44;margin-top:6px;">퍼실리테이션 강좌 수강 신청 접수증</div>' +
      '<div style="font-size:10.5pt;color:#5d6677;margin-top:6px;">서로 다른 생각이 한 방향을 찾도록 — 연결LAB 퍼실리테이션 강좌</div>' +
    '</td></tr>' +
    '<tr><td style="padding:14px 4px 22px;">' +
      '<table width="100%" cellspacing="0" cellpadding="0" style="border:2px dashed #e8573f;"><tr>' +
        ticket_('접수번호', c.receiptNo) + ticket_('신청 과정', trackShort_(c.track)) + ticket_('신청일시', c.submittedAt) +
      '</tr></table>' +
    '</td></tr>' +
  '</table>' +
  '<p style="font-size:12.5pt;line-height:1.8;margin:22px 0 16px;"><b>' + esc_(c.name) + '</b>님, 수강 신청해 주셔서 감사합니다.<br>' +
  '접수 후 입력하신 연락처로 <b style="color:#e8573f;">수강 확정과 세부 일정</b>을 안내해 드립니다.</p>' +
  '<div style="font-size:10pt;font-weight:bold;color:#e8573f;letter-spacing:2px;margin-bottom:6px;">신청 내용</div>' +
  '<table width="100%" cellspacing="0" cellpadding="0" style="border-top:2px solid #e8573f;">' + rows_(c, '#c8432d', '#efe8dc') + '</table>' +
  '<div style="font-size:10pt;font-weight:bold;color:#e8573f;letter-spacing:2px;margin:22px 0 8px;">이렇게 배웁니다 · 4단계</div>' +
  '<table width="100%" cellspacing="6" cellpadding="0"><tr>' +
    step_('STEP 1', '역할과 기본 원리', '참여를 이끄는 진행자의 원리') +
    step_('STEP 2', '질문 설계', '목적에 맞는 질문과 대화 흐름') +
    step_('STEP 3', '발산·수렴 도구', '의견을 꺼내고 모으는 도구') +
    step_('STEP 4', '워크숍 실습', '직접 진행하고 결과 정리') +
  '</tr></table>' +
  footer_('본 문서는 수강 신청 접수를 확인하는 안내문이며, 수강 확정은 별도 안내로 이루어집니다.') +
  '</body></html>';
}

function ticket_(label, value) {
  return '<td style="padding:14px 18px;vertical-align:top;">' +
    '<div style="font-size:8.5pt;color:#5d6677;">' + label + '</div>' +
    '<div style="font-size:11.5pt;font-weight:bold;color:#1f2a44;margin-top:4px;white-space:nowrap;">' + (value ? esc_(value) : '-') + '</div></td>';
}
function label_(key) {
  if (key === 'experience') return '진행 경험';
  for (var i = 0; i < QUESTIONS.length; i++) if (QUESTIONS[i].key === key) return QUESTIONS[i].title;
  return key;
}

function rows_(c, labelColor, lineColor) {
  return PDF_ROWS.map(function (k) {
    var v = c[k];
    return '<tr>' +
      '<th style="width:110px;white-space:nowrap;text-align:left;vertical-align:top;padding:9px 12px;font-size:11pt;color:' + labelColor + ';border-bottom:1px solid ' + lineColor + ';">' + label_(k) + '</th>' +
      '<td style="padding:9px 12px;font-size:11pt;color:#1d2433;border-bottom:1px solid ' + lineColor + ';line-height:1.6;">' + (v ? esc_(v) : '<span style="color:#9aa1ad;">-</span>') + '</td>' +
      '</tr>';
  }).join('');
}

function step_(no, title, desc) {
  return '<td style="vertical-align:top;border:1px solid #efe8dc;border-top:3px solid #e8573f;padding:12px 14px;width:25%;">' +
    '<div style="font-size:8.5pt;font-weight:bold;color:#e8573f;letter-spacing:1px;">' + no + '</div>' +
    '<div style="font-size:11pt;font-weight:bold;margin:4px 0 4px;">' + title + '</div>' +
    '<div style="font-size:9pt;color:#5d6677;line-height:1.5;">' + desc + '</div></td>';
}

function footer_(note) {
  return '<table width="100%" cellspacing="0" cellpadding="0" style="margin-top:26px;border-top:1px solid #e3ddd2;">' +
    '<tr><td style="padding-top:14px;font-size:9pt;color:#5d6677;line-height:1.7;">' +
      '<b style="color:#1f2a44;">연결LAB</b> · 원탁토론 전문 퍼실리테이터 (사람 × AI × 실행)<br>' +
      esc_(CONFIG.SITE_URL) + '<br><span style="color:#9aa1ad;">' + note + '</span>' +
    '</td></tr></table>';
}

function esc_(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\n/g, '<br>');
}

/* =========================================================
   점검·재발송 (편집기에서 직접 실행)
   ========================================================= */

/** 메일을 보내지 않고 권한·한도·PDF 만들기를 점검 */
function diagnose() {
  var steps = [
    ['계정', function () { return Session.getEffectiveUser().getEmail() || '(읽을 수 없음)'; }],
    ['메일 권한·남은 발송 한도', function () { return '오늘 남은 발송 가능 건수: ' + MailApp.getRemainingDailyQuota(); }],
    ['설문지 연결', function () { var id = PropertiesService.getScriptProperties().getProperty('FORM_ID'); return id ? FormApp.openById(id).getTitle() : '아직 setup() 전'; }],
    ['발송 이력 시트', function () { var sh = historySheet_(SpreadsheetApp.getActiveSpreadsheet()); return '기록 ' + Math.max(sh.getLastRow() - 1, 0) + '건'; }],
    ['제출 트리거', function () { return ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'onFormSubmit'; }).length + '개'; }],
    ['PDF 만들기', function () {
      var c = { name: '점검', email: 'check@example.com', receiptNo: receiptNo_(new Date()), submittedAt: '점검' };
      PDF_ROWS.forEach(function (k) { c[k] = c[k] || '점검'; }); c.track = TRACKS[0].label;
      var pdf = buildPdf_(c); return pdf.getName() + ' (' + Math.round(pdf.getBytes().length / 1024) + 'KB)';
    }]
  ];
  steps.forEach(function (s) {
    try { console.log('✅ ' + s[0] + ' — ' + s[1]()); }
    catch (err) { console.log('❌ ' + s[0] + ' — ' + msg_(err)); }
  });
}

/** 응답 시트의 마지막 응답을 다시 처리 (시험·재발송용) */
function processLastResponse() {
  var sheet = responseSheet_();
  if (sheet.getLastRow() < 2) { console.log('응답이 아직 없습니다.'); return; }
  processRow_(sheet, sheet.getLastRow(), '수동 (마지막 응답 재처리)');
  console.log('처리 결과는 응답 시트의 "발송 상태" 칸을 확인하세요.');
}

/** 특정 줄 번호를 다시 처리: 아래 숫자를 바꾼 뒤 실행 */
function resendRow() {
  var ROW = 2;
  processRow_(responseSheet_(), ROW, '수동 (' + ROW + '행 재발송)');
  console.log(ROW + '번째 줄을 다시 처리했습니다. "발송 상태" 칸을 확인하세요.');
}
