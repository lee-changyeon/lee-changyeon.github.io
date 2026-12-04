/**
 * 강의 참여 배지 — 구글 설문지 + 응답 시트용 Apps Script
 *
 * 붙여 넣는 곳: "강의배지" 스프레드시트 → 확장 프로그램 → Apps Script
 *   (스프레드시트 없이 새 Apps Script 프로젝트에 붙여 넣어도 됩니다. setup이 스프레드시트를 새로 만듭니다.)
 *
 * 1) setup() 한 번 실행
 *    - 배지 신청 설문지를 만들고 스프레드시트를 응답 시트로 연결
 *    - '강의 목록' 시트(참여 코드 ↔ 강의명)와 '발급 이력' 시트 준비
 *    - 설문지 제출 트리거(onFormSubmit) 설치, 설문지 주소를 실행 로그에 출력
 * 2) 강의할 때마다 '강의 목록' 시트에 한 줄 추가 (참여 코드 · 강의명 · 강의일 · 장소 · 발급 가능 O/X)
 *    - 참여 코드는 참여자가 입력하지 않습니다 (강의를 구분하는 메모용 칸)
 *    - 강의가 끝나면 그 강의만 발급 가능 O, 지난 강의는 X로 바꿔 둠
 * 3) 참여자가 설문지에 이름·이메일을 내면
 *    - 지금 발급 가능(O)인 강의(여러 개면 강의일이 가장 늦은 것)로 배지 번호를 매기고 배지 PDF를 이메일로 발송
 *    - 발급 가능(O)인 강의가 없으면 발급하지 않음
 *    - 예전 설문지에 '참여 코드' 질문이 남아 있으면 removeCodeQuestion()을 한 번 실행
 *    - 같은 이메일이 같은 강의 배지를 다시 신청하면 같은 배지 번호로 다시 보내 줌
 *    - 응답 시트 오른쪽 칸(배지 번호·발급 상태·처리 시각)과 '발급 이력' 시트에 기록
 */

var CONFIG = {
  FORM_TITLE: '연결LAB 방문 인증 배지',
  FORM_DESCRIPTION: '연결LAB 강의에 참여하신 분께 방문 인증 배지(PDF)를 발급합니다.\n이름과 이메일을 입력하시면 입력하신 이메일로 배지가 발송됩니다.',
  CONFIRMATION: '배지 신청이 접수되었습니다. 곧 입력하신 이메일로 배지(PDF)를 보내 드립니다. 메일이 보이지 않으면 스팸함도 확인해 주세요.',
  SENDER_NAME: '연결LAB',
  SITE_URL: 'https://lee-changyeon.github.io',
  ISSUER: '연결LAB',
  NOTIFY_OWNER: true,          // 운영자(이 스크립트 소유자)에게 숨은참조로 사본 보내기
  MAX_PER_EMAIL_PER_HOUR: 3,   // 같은 이메일로 1시간 최대 발송 건수
  TIMEZONE: 'Asia/Seoul',
  SPREADSHEET_TITLE: '강의배지'
};

/** 설문지 질문 = 응답 시트 열 제목. 제목을 바꾸면 스크립트도 같이 바꿔야 합니다. */
var QUESTIONS = [
  { key: 'name', title: '이름', type: 'text', required: true, help: '배지에 들어갈 이름입니다.' },
  { key: 'email', title: '이메일', type: 'email', required: true, help: '배지(PDF)를 받을 주소' },
  { key: 'agree', title: '개인정보 수집·이용 동의', type: 'agree', required: true,
    help: '배지 발급과 발급 확인을 위해 이름·이메일을 수집·이용합니다.' }
];

var BADGE_PREFIX = 'LAB';
var STATUS_HEADERS = ['배지 번호', '발급 상태', '처리 시각'];
/** 강의마다 한 줄: 발급 가능(O)인 강의로 배지를 발급합니다. */
var LECTURE_SHEET = '강의 목록';
var LECTURE_HEADERS = ['참여 코드', '강의명', '강의일', '장소', '발급 가능'];
/** 처리할 때마다 한 줄씩 쌓이는 기록 시트 */
var HISTORY_SHEET = '발급 이력';
var HISTORY_HEADERS = ['처리 시각', '처리 방식', '응답 행', '배지 번호', '이름', '이메일', '강의명', '결과', '상세', 'PDF', '운영자 사본'];

/* =========================================================
   설치
   ========================================================= */

function setup() {
  var ss = spreadsheet_(true);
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
    console.log('✅ 설문지를 만들고 스프레드시트를 응답 시트로 연결했습니다.');
  } else {
    console.log('ℹ️ 이미 만든 설문지가 있어 그대로 사용합니다.');
  }
  lectureSheet_(ss);
  historySheet_(ss);
  console.log('✅ "' + LECTURE_SHEET + '" · "' + HISTORY_SHEET + '" 시트를 준비했습니다.');
  ensureTrigger_(ss);
  SpreadsheetApp.flush();
  console.log('스프레드시트: ' + ss.getUrl());
  logLinks_(form);
}

/** 붙여 넣은 곳이 스프레드시트면 그것을, 아니면 만들어 둔(또는 새로 만든) 스프레드시트를 씁니다. */
function spreadsheet_(createIfMissing) {
  var props = PropertiesService.getScriptProperties();
  var active = null;
  try { active = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { active = null; }
  if (active) { props.setProperty('SHEET_ID', active.getId()); return active; }
  var id = props.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  if (!createIfMissing) throw new Error('스프레드시트가 없습니다. setup()을 먼저 실행하세요.');
  var ss = SpreadsheetApp.create(CONFIG.SPREADSHEET_TITLE);
  props.setProperty('SHEET_ID', ss.getId());
  console.log('✅ 스프레드시트 "' + CONFIG.SPREADSHEET_TITLE + '"를 새로 만들었습니다.');
  return ss;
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
  console.log('▼ 아래 한 줄을 홈페이지 config.js에 넣어 주세요 (또는 Claude에게 전달)');
  console.log("BADGE_FORM_URL: '" + form.getPublishedUrl() + "',");
}

/* =========================================================
   강의 목록
   ========================================================= */

function lectureSheet_(ss) {
  var sh = ss.getSheetByName(LECTURE_SHEET);
  if (!sh) {
    sh = ss.insertSheet(LECTURE_SHEET, 0);
    sh.appendRow(LECTURE_HEADERS);
    sh.appendRow(['예시-0000', '예시 강의 (이 줄을 지우고 실제 강의를 적으세요)', Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy.MM.dd'), '', 'X']);
    sh.getRange(1, 1, 1, LECTURE_HEADERS.length).setFontWeight('bold').setBackground('#e8573f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@');
    sh.getRange('C:C').setNumberFormat('@');
    sh.setColumnWidth(2, 320);
    sh.getRange('E2:E').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['O', 'X'], true).build());
  }
  return sh;
}

/** 지금 발급 중인 강의: 발급 가능이 O인 줄 가운데 강의일이 가장 늦은 것 (같으면 아래쪽 줄). 없으면 null */
function currentLecture_(ss) {
  var rows = lectureSheet_(ss).getDataRange().getValues().slice(1);
  var best = null;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var title = String(r[1]).trim();
    if (!title || String(r[4]).trim().toUpperCase() !== 'O') continue;
    var d = r[2] instanceof Date ? Utilities.formatDate(r[2], CONFIG.TIMEZONE, 'yyyy.MM.dd') : String(r[2]).trim();
    if (!best || d >= best.date) best = { code: String(r[0]).trim(), title: title, date: d, place: String(r[3]).trim() };
  }
  return best;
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

/** 응답 시트의 한 줄을 처리 (재발송에도 사용). via: 처리 방식 — '발급 이력'에 기록 */
function processRow_(sheet, row, via) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var stage = '읽기';
  var c = null;
  var ss = sheet.getParent();
  var log = { via: via || '수동 재처리', row: row, pdfName: '', ownerCopy: '' };
  var cols = ensureStatusHeaders_(sheet);

  function finish(badgeNo, status, result) {
    writeStatus_(sheet, row, cols, badgeNo, status);
    log.badgeNo = badgeNo; log.status = status; log.result = result;
    logHistory_(ss, c, log);
  }

  try {
    c = readRow_(sheet, row);

    stage = '검사';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) { finish('', '발급 안 함: 이메일 형식 오류', '발급 안 함'); return; }
    if (!c.agree) { finish('', '발급 안 함: 개인정보 동의 없음', '발급 안 함'); return; }
    if (!c.name) { finish('', '발급 안 함: 이름 없음', '발급 안 함'); return; }

    stage = '강의 찾기';
    var lec = currentLecture_(ss);
    if (!lec) { finish('', '발급 안 함: 발급 가능(O)인 강의 없음', '발급 중인 강의 없음'); return; }
    c.lecture = lec.title; c.lectureDate = lec.date; c.place = lec.place;

    stage = '발송 한도';
    var limited = rateLimit_(c.email);
    if (limited) { finish('', '발급 안 함: ' + limited, '발송 제한'); return; }

    var now = new Date();
    // 같은 이메일·같은 강의로 이미 발급한 배지가 있으면 그 번호를 다시 씀
    c.badgeNo = c.badgeNo || issuedBadgeNo_(ss, c.email, c.lecture) || badgeNo_(now);
    c.issuedAt = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy.MM.dd');

    stage = 'PDF 만들기';
    var pdf = null, pdfError = '';
    try { pdf = buildPdf_(c); } catch (err) { pdfError = msg_(err); console.error('[PDF] ' + pdfError); }

    stage = '메일 보내기';
    var sent = sendMail_(c, pdf);
    log.pdfName = pdf ? pdf.getName() : '없음 (PDF 오류: ' + pdfError + ')';
    log.ownerCopy = sent && sent.ownerCopy ? '보냄' : '안 보냄';

    finish(c.badgeNo,
      pdf ? '발급 완료' : '발급 완료 (PDF 없이 · PDF 오류: ' + pdfError + ')',
      pdf ? '발급 완료' : '발급 완료 (PDF 없이)');
  } catch (err) {
    console.error('[' + stage + '] ' + (err && err.stack ? err.stack : err));
    try { finish('', '오류 [' + stage + ']: ' + msg_(err), '오류'); } catch (e2) { console.error(e2); }
  } finally {
    lock.releaseLock();
  }
}

/** '발급 이력'에서 같은 이메일·강의로 발급 완료된 배지 번호 찾기 */
function issuedBadgeNo_(ss, email, lecture) {
  var rows = historySheet_(ss).getDataRange().getValues().slice(1);
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    if (String(r[5]).toLowerCase() === email && String(r[6]) === lecture && String(r[7]).indexOf('발급 완료') === 0 && r[3]) return String(r[3]);
  }
  return '';
}

/* ---------------- 발급 이력 시트 ---------------- */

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

/** 처리 1건을 '발급 이력' 시트 맨 아래에 추가 (기록 실패가 발송을 막지 않도록 오류는 삼킴) */
function logHistory_(ss, c, log) {
  try {
    historySheet_(ss).appendRow([
      Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy.MM.dd HH:mm:ss'),
      log.via,
      log.row,
      log.badgeNo || '',
      c ? c.name : '',
      c ? c.email : '',
      c && c.lecture ? c.lecture : '',
      log.result || '',
      log.status || '',
      log.pdfName || '',
      log.ownerCopy || ''
    ]);
  } catch (err) {
    console.error('[발급 이력 기록] ' + msg_(err));
  }
}

function readRow_(sheet, row) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var values = sheet.getRange(row, 1, 1, lastCol).getValues()[0];
  var byTitle = {};
  headers.forEach(function (h, i) { byTitle[String(h).trim()] = values[i]; });
  var c = { badgeNo: String(byTitle['배지 번호'] || '') };
  QUESTIONS.forEach(function (q) {
    var v = byTitle[q.title];
    c[q.key] = String(v == null ? '' : v).trim().slice(0, 200);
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

function writeStatus_(sheet, row, cols, badgeNo, status) {
  if (badgeNo) sheet.getRange(row, cols['배지 번호']).setValue(badgeNo);
  sheet.getRange(row, cols['발급 상태']).setValue(status);
  sheet.getRange(row, cols['처리 시각']).setValue(Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy.MM.dd HH:mm:ss'));
}

function responseSheet_() {
  var ss = spreadsheet_(false);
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

function badgeNo_(now) {
  return BADGE_PREFIX + '-' + Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyMMdd') + '-' + Math.floor(Math.random() * 9000 + 1000);
}

function msg_(err) { return String(err && err.message ? err.message : err).slice(0, 200); }

/* =========================================================
   메일
   ========================================================= */

function sendMail_(c, pdf) {
  var subject = '연결LAB 방문 인증 배지가 발급되었습니다 (' + c.badgeNo + ')';
  var lead = '「' + c.lecture + '」에 참여해 주셔서 감사합니다. 방문 인증 배지를 보내 드립니다.';
  var attach = pdf ? '배지는 첨부한 PDF에서 확인하고 저장하실 수 있습니다.' : '배지 정보는 아래와 같습니다.';
  var summary = '배지 번호: ' + c.badgeNo + '\n강의: ' + c.lecture + (c.lectureDate ? '\n강의일: ' + c.lectureDate : '') + '\n발급일: ' + c.issuedAt;
  var text = c.name + '님, 안녕하세요.\n\n' + lead + '\n\n' + summary + '\n' + attach + '\n\n' + CONFIG.SITE_URL;
  var html = '<div style="' + FONT_ + 'font-size:15px;line-height:1.8;color:#1d2433;max-width:560px;">' +
    '<p><b>' + esc_(c.name) + '</b>님, 안녕하세요.</p><p>' + esc_(lead) + '</p>' +
    '<p style="padding:12px 16px;background:#faf7f2;border-left:4px solid #e8573f;">배지 번호 <b>' + esc_(c.badgeNo) + '</b><br>' +
      '강의 ' + esc_(c.lecture) + (c.lectureDate ? ' · ' + esc_(c.lectureDate) : '') + '<br>' + attach + '</p>' +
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
   PDF — 방문 인증 배지 (테두리 없는 흰 바탕 + 모션 로고 엠블럼)
   주의: Apps Script의 HTML→PDF 변환은 배경색(background·bgcolor)을 모두 지우고 흰 글자를 회색으로 바꿉니다.
        색 면은 SVG로 그리고, 나머지는 테두리 선과 글자색으로만 꾸밉니다.
   ========================================================= */

var FONT_ = "font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif;";

function buildPdf_(c) {
  var name = '연결LAB_방문인증배지_' + c.badgeNo + '.pdf';
  return Utilities.newBlob(badgeHtml_(c), MimeType.HTML, 'badge.html').getAs(MimeType.PDF).setName(name);
}

/** 배지 한 장 (A5 가로). apps-script/samples/badge-sample.html 과 같은 디자인 */
/** 엠블럼: 연결LAB 모션 로고(정면 한 장면)를 금빛 후광 위에 올린 이미지.
 *  이미지 데이터는 Emblem.gs 의 BADGE_EMBLEM_IMG_ (같은 프로젝트에 Emblem.gs 파일이 있어야 함).
 *  PDF는 움직이지 않으므로 영상 대신 정지 화면을 넣는다. */
function badgeEmblem_() {
  if (typeof BADGE_EMBLEM_IMG_ === 'string' && BADGE_EMBLEM_IMG_.indexOf('data:image/') === 0) {
    return '<img src="' + BADGE_EMBLEM_IMG_ + '" width="160" height="160" alt="연결LAB">';
  }
  return BADGE_EMBLEM_SVG_;
}

/** 예비 엠블럼 (Emblem.gs 가 없을 때): 금빛 후광(빛살 + 금색 테) 위에 코랄 원과 흰 고리 */
var BADGE_EMBLEM_SVG_ =
  '<svg width="150" height="150" viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg">' +
    '<polygon fill="#f2c94c" points="90,6 98.6,24.6 111.7,8.9 115.3,29 132,17.3 130.2,37.6 149.4,30.6 142.4,49.8 162.7,48 151,64.7 171.1,68.3 155.4,81.4 174,90 155.4,98.6 171.1,111.7 151,115.3 162.7,132 142.4,130.2 149.4,149.4 130.2,142.4 132,162.7 115.3,151 111.7,171.1 98.6,155.4 90,174 81.4,155.4 68.3,171.1 64.7,151 48,162.7 49.8,142.4 30.6,149.4 37.6,130.2 17.3,132 29,115.3 8.9,111.7 24.6,98.6 6,90 24.6,81.4 8.9,68.3 29,64.7 17.3,48 37.6,49.8 30.6,30.6 49.8,37.6 48,17.3 64.7,29 68.3,8.9 81.4,24.6"/>' +
    '<circle cx="90" cy="90" r="68" fill="#f8e3a3"/>' +
    '<circle cx="90" cy="90" r="64" fill="none" stroke="#c9962b" stroke-width="3"/>' +
    '<circle cx="90" cy="90" r="58" fill="#e8573f"/>' +
    '<circle cx="90" cy="90" r="50" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.55"/>' +
    '<circle cx="77" cy="90" r="17" fill="none" stroke="#ffffff" stroke-width="7"/>' +
    '<circle cx="103" cy="90" r="17" fill="none" stroke="#ffffff" stroke-width="7"/>' +
  '</svg>';

function badgeHtml_(c) {
  return '<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A5 landscape;margin:10mm;}</style></head>' +
  '<body style="margin:0;' + FONT_ + 'color:#1d2433;">' +
  '<table width="100%" cellspacing="0" cellpadding="0">' +
    '<tr><td style="padding:20px 30px 22px;text-align:center;">' +
      badgeEmblem_() +
      '<div style="font-size:9pt;font-weight:bold;letter-spacing:4px;color:#c8432d;margin-top:12px;">CERTIFIED VISITOR</div>' +
      '<div style="font-size:18pt;font-weight:bold;color:#1f2a44;margin-top:2px;">방문 인증 배지</div>' +
      '<div style="font-size:26pt;font-weight:bold;color:#1d2433;margin-top:12px;">' + esc_(c.name) + '</div>' +
      '<div style="font-size:11.5pt;color:#5d6677;margin-top:6px;line-height:1.6;">「' + esc_(c.lecture) + '」에 참여하였음을 인증합니다.</div>' +
      '<table cellspacing="0" cellpadding="0" align="center" style="margin:16px auto 0;"><tr>' +
        cell_('강의일', c.lectureDate || '-') + cell_('발급일', c.issuedAt) + cell_('배지 번호', c.badgeNo) +
      '</tr></table>' +
      '<div style="font-size:8.5pt;color:#9aa1ad;margin-top:12px;">발급 ' + esc_(CONFIG.ISSUER) + ' · ' + esc_(CONFIG.SITE_URL) + '</div>' +
    '</td></tr>' +
  '</table>' +
  '</body></html>';
}

function cell_(label, value) {
  return '<td style="padding:10px 18px 0;text-align:center;">' +
    '<div style="font-size:8pt;color:#9aa1ad;">' + label + '</div>' +
    '<div style="font-size:10.5pt;font-weight:bold;color:#1f2a44;margin-top:2px;white-space:nowrap;">' + esc_(value) + '</div></td>';
}

function esc_(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\n/g, '<br>');
}

/* =========================================================
   점검·재발송 (편집기에서 직접 실행)
   ========================================================= */

/** 메일을 보내지 않고 권한·한도·강의 목록·PDF 만들기를 점검 */
function diagnose() {
  var steps = [
    ['계정', function () { return Session.getEffectiveUser().getEmail() || '(읽을 수 없음)'; }],
    ['메일 권한·남은 발송 한도', function () { return '오늘 남은 발송 가능 건수: ' + MailApp.getRemainingDailyQuota(); }],
    ['스프레드시트', function () { return spreadsheet_(false).getName(); }],
    ['설문지 연결', function () { var id = PropertiesService.getScriptProperties().getProperty('FORM_ID'); return id ? FormApp.openById(id).getTitle() : '아직 setup() 전'; }],
    ['강의 목록', function () {
      var rows = lectureSheet_(spreadsheet_(false)).getDataRange().getValues().slice(1);
      var open = rows.filter(function (r) { return String(r[1]).trim() && String(r[4]).trim().toUpperCase() === 'O'; }).length;
      var cur = currentLecture_(spreadsheet_(false));
      return '전체 ' + rows.length + '개 · 발급 가능 ' + open + '개 · 지금 발급할 강의: ' + (cur ? cur.title + ' (' + cur.date + ')' : '없음');
    }],
    ['발급 이력 시트', function () { var sh = historySheet_(spreadsheet_(false)); return '기록 ' + Math.max(sh.getLastRow() - 1, 0) + '건'; }],
    ['제출 트리거', function () { return ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'onFormSubmit'; }).length + '개'; }],
    ['PDF 만들기', function () {
      var c = { name: '점검', email: 'check@example.com', badgeNo: badgeNo_(new Date()), lecture: '점검용 강의', lectureDate: '2026.12.04', issuedAt: '2026.12.04' };
      var pdf = buildPdf_(c);
      var emblem = badgeEmblem_().indexOf('<img') === 0 ? '모션 로고 이미지' : '예비 SVG (Emblem.gs 없음)';
      return pdf.getName() + ' (' + Math.round(pdf.getBytes().length / 1024) + 'KB) · 엠블럼: ' + emblem;
    }]
  ];
  steps.forEach(function (s) {
    try { console.log('✅ ' + s[0] + ' — ' + s[1]()); }
    catch (err) { console.log('❌ ' + s[0] + ' — ' + msg_(err)); }
  });
}

/** 이미 만든 설문지에서 '참여 코드' 질문을 지우고 제목·안내 문구를 CONFIG 문구로 바꿈 (문구를 고친 뒤에도 실행) */
function removeCodeQuestion() {
  var id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  if (!id) { console.log('❌ 아직 setup()을 실행하지 않았습니다.'); return; }
  var form = FormApp.openById(id);
  var removed = 0;
  form.getItems().forEach(function (item) {
    if (item.getTitle().trim() === '참여 코드') { form.deleteItem(item); removed++; }
  });
  form.setTitle(CONFIG.FORM_TITLE).setDescription(CONFIG.FORM_DESCRIPTION).setConfirmationMessage(CONFIG.CONFIRMATION);
  console.log(removed ? '✅ 참여 코드 질문을 지웠습니다.' : 'ℹ️ 참여 코드 질문이 이미 없습니다.');
  console.log('✅ 설문지 제목·안내 문구를 바꿨습니다: ' + CONFIG.FORM_TITLE);
}

/** 응답 시트의 마지막 응답을 다시 처리 (시험·재발송용) */
function processLastResponse() {
  var sheet = responseSheet_();
  if (sheet.getLastRow() < 2) { console.log('응답이 아직 없습니다.'); return; }
  processRow_(sheet, sheet.getLastRow(), '수동 (마지막 응답 재처리)');
  console.log('처리 결과는 응답 시트의 "발급 상태" 칸을 확인하세요.');
}

/** 특정 줄 번호를 다시 처리: 아래 숫자를 바꾼 뒤 실행 */
function resendRow() {
  var ROW = 2;
  processRow_(responseSheet_(), ROW, '수동 (' + ROW + '행 재발송)');
  console.log(ROW + '번째 줄을 다시 처리했습니다. "발급 상태" 칸을 확인하세요.');
}
