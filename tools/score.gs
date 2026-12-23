/* 코인 달리기 주간 순위. 구글 시트에 붙여 쓰는 Apps Script 웹앱입니다.
   설치: 새 구글 시트 → 확장 프로그램 → Apps Script → 이 내용을 붙여 넣기 → 배포 → 새 배포 → 웹 앱
        (실행: 나, 액세스: 모든 사용자) → 나온 주소를 data/game.json 의 api 에 넣고 python3 tools/build.py
   한 주는 월요일 0시부터 일요일 24시까지(한국 시간)이고, 한 사람(기기)당 그 주의 최고 기록 한 줄만 남습니다.
   지우고 싶은 이름은 시트에서 그 줄을 삭제하면 됩니다. */
const TAB = '기록', HEAD = ['주(월요일)', '시각', '이름', '코인', '확인 번호', '기기'], TOP = 5, MAX = 600;

function doGet(e) { return out(board(id(e && e.parameter && e.parameter.who))); }

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(8000);
  try {
    const b = JSON.parse(e.postData.contents), name = clean(b.name), score = Math.floor(Number(b.score)), who = id(b.who);
    if (!name || !who || !(score > 0 && score <= MAX)) return out({ error: 'bad' });
    const sh = tab(), week = monday(0), rows = read(sh), i = rows.findIndex(r => r.week === week && r.who === who);
    const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    if (i < 0) {
      const used = rows.filter(r => r.week === week).map(r => r.code); let code;
      do code = String(1000 + Math.floor(Math.random() * 9000)); while (used.length < 5000 && used.indexOf(code) >= 0);
      sh.getRange(rows.length + 2, 1, 1, 6).setValues([[week, now, name, score, code, who]]);
    } else if (score > rows[i].score) sh.getRange(i + 2, 2, 1, 3).setValues([[now, name, score]]);
    else sh.getRange(i + 2, 3).setValue(name);
    SpreadsheetApp.flush();
    return out(board(who));
  } finally { lock.releaseLock(); }
}

function board(who) {
  const rows = read(tab()), of = w => rows.filter(r => r.week === w).sort((a, b) => b.score - a.score || (a.at < b.at ? -1 : 1));
  const now = of(monday(0)), last = of(monday(1))[0], k = who ? now.findIndex(r => r.who === who) : -1;
  return {
    top: now.slice(0, TOP).map(r => ({ name: r.name, score: r.score, me: !!who && r.who === who })),
    me: k < 0 ? null : { rank: k + 1, name: now[k].name, score: now[k].score, code: now[k].code },
    last: last ? { name: last.name, score: last.score, code: who && last.who === who ? last.code : '' } : null
  };
}
function tab() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(); let sh = ss.getSheetByName(TAB);
  if (!sh) { sh = ss.insertSheet(TAB); sh.getRange('A:C').setNumberFormat('@'); sh.getRange('E:F').setNumberFormat('@'); sh.getRange(1, 1, 1, 6).setValues([HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function read(sh) {
  const n = sh.getLastRow() - 1; if (n < 1) return [];
  return sh.getRange(2, 1, n, 6).getDisplayValues().map(r => ({ week: r[0], at: r[1], name: r[2], score: Number(r[3].replace(/,/g, '')) || 0, code: r[4], who: r[5] }));
}
function monday(back) { const d = new Date(Date.now() + 9 * 36e5); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7 - 7 * back); return d.toISOString().slice(0, 10); }
function clean(s) { return String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').replace(/^[\s=+\-@']+/, '').trim().slice(0, 10); }
function id(s) { return String(s || '').replace(/[^\w-]/g, '').slice(0, 40); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
