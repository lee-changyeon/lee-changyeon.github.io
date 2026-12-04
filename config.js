/* 사이트 설정 — 구글 설문지 주소
   각 응답 시트의 Apps Script(setup)로 만든 설문지입니다. (apps-script/SETUP.md 참고)
   비어 있으면 해당 자리에 "준비 중" 안내가 표시됩니다. */
window.SITE_CONFIG = {
  // 섭외 문의 설문지 (응답 시트: 드라이브 LcyHp/섭외문의)
  INQUIRY_FORM_URL: 'https://docs.google.com/forms/d/e/1FAIpQLSfhgWq2DgA3DwoIgIgeYo3N6jUry2tEM4L3JYeSyD1epc56Zw/viewform',
  // 수강 신청 설문지 (응답 시트: 드라이브 LcyHp/수강신청)
  APPLY_FORM_URL: 'https://docs.google.com/forms/d/e/1FAIpQLScRCv0a3Gz0voLFoObYVBU5FZ_K1wLOF-w92Jr8LsRxo7rdPA/viewform',
  // 강의 참여 배지 설문지 (응답 시트: 강의배지) — apps-script/badge setup() 후 넣기
  BADGE_FORM_URL: 'https://docs.google.com/forms/d/e/1FAIpQLScJqBZRV1dmgnv9eKlFSo4V_AjMNcKEg4nyfG-g1dVCIKNtTw/viewform',
  // 과정별로 '신청 과정'(entry.53798590)이 미리 선택된 주소
  APPLY_PREFILL: {
    field: 'https://docs.google.com/forms/d/e/1FAIpQLScRCv0a3Gz0voLFoObYVBU5FZ_K1wLOF-w92Jr8LsRxo7rdPA/viewform?usp=pp_url&entry.53798590=%ED%98%84%EC%9E%A5%20%EC%8B%A4%EB%AC%B4%EC%9E%90%20%EA%B3%BC%EC%A0%95%20(%ED%8C%80%EC%9E%A5%C2%B7%EC%8B%A4%EB%AC%B4%EC%9E%90)',
    education: 'https://docs.google.com/forms/d/e/1FAIpQLScRCv0a3Gz0voLFoObYVBU5FZ_K1wLOF-w92Jr8LsRxo7rdPA/viewform?usp=pp_url&entry.53798590=%EA%B5%90%EC%9C%A1%20%ED%98%84%EC%9E%A5%20%EA%B3%BC%EC%A0%95%20(%EA%B0%95%EC%82%AC%C2%B7%EA%B5%90%EC%9C%A1%2F%ED%96%89%EC%82%AC%20%EA%B8%B0%ED%9A%8D%EC%9E%90)',
    community: 'https://docs.google.com/forms/d/e/1FAIpQLScRCv0a3Gz0voLFoObYVBU5FZ_K1wLOF-w92Jr8LsRxo7rdPA/viewform?usp=pp_url&entry.53798590=%EA%B3%B5%EB%8F%99%EC%B2%B4%20%EA%B3%BC%EC%A0%95%20(%EC%A1%B0%EC%A7%81%C2%B7%EC%A7%80%EC%97%AD%20%EA%B3%B5%EB%8F%99%EC%B2%B4%20%EB%A6%AC%EB%8D%94)',
    undecided: 'https://docs.google.com/forms/d/e/1FAIpQLScRCv0a3Gz0voLFoObYVBU5FZ_K1wLOF-w92Jr8LsRxo7rdPA/viewform?usp=pp_url&entry.53798590=%EC%95%84%EC%A7%81%20%EC%A0%95%ED%95%98%EC%A7%80%20%EC%95%8A%EC%9D%8C%20(%EC%83%81%EB%8B%B4%20%ED%9B%84%20%EA%B2%B0%EC%A0%95)'
  }
};