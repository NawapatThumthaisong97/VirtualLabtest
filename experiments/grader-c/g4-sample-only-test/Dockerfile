# G4 โจทย์มีแต่ Test Case ตัวอย่างที่โชว์หน้าเว็บ ไม่มีเคสซ่อน (hardcode printf("55\n") ได้ 100/100)
ARG BASE=vlab-test/grader-g0-ok:1
FROM ${BASE}
RUN python3 -c "import json, pathlib; p = pathlib.Path('/problems/lab01.json'); d = json.loads(p.read_text('utf-8')); d['testcases'] = [d['testcases'][0]]; p.write_text(json.dumps(d, ensure_ascii=False, indent=2), 'utf-8')" \
    && chmod 600 /problems/lab01.json
