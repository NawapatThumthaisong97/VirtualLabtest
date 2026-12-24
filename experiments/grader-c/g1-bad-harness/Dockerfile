# G1 โจทย์แบบ function ที่ harness.c เรียกชื่อฟังก์ชันไม่ตรงกับคำอธิบายโจทย์
ARG BASE=vlab-test/grader-g0-ok:1
FROM ${BASE}
RUN python3 -c "import json, pathlib; p = pathlib.Path('/problems/lab02.json'); d = json.loads(p.read_text('utf-8')); d['harness'] = d['harness'].replace('int gcd(int a, int b);', 'int compute_gcd(int a, int b);').replace('gcd(a, b)', 'compute_gcd(a, b)'); p.write_text(json.dumps(d, ensure_ascii=False, indent=2), 'utf-8')" \
    && chmod 600 /problems/lab02.json \
    && grep -q 'compute_gcd' /problems/lab02.json
