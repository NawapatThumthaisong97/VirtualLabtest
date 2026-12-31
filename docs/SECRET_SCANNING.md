# ตรวจ secret ก่อน commit

repo นี้เป็น public ใช้ [betterleaks](https://github.com/betterleaks/betterleaks) v2.0.3 ตรวจ 2 ชั้น

- pre-commit บนเครื่อง: ตรวจเฉพาะบรรทัดที่ `git add` แล้ว
- CI `Secret scan`: ตรวจทุกไฟล์ปัจจุบัน และทุก commit ของ PR ถูกเรียกจาก `ci.yml` ทุก PR และทุก push เข้า `main` (ดู [CI.md](CI.md))

กฎอยู่ใน `.betterleaks.toml`

## ติดตั้ง

ต้องมี Git, Python 3 และ pre-commit 3.0 ขึ้นไป

| เครื่อง | คำสั่ง |
|---|---|
| Windows | `py -m pip install pre-commit` ต้องมี Git Bash (มากับ Git for Windows) เพราะ hook เรียก `bash` |
| macOS | `brew install pre-commit` |
| Linux | `pipx install pre-commit` |

จากนั้นรันครั้งเดียวต่อ clone ที่ root ของ repo

```bash
pre-commit install --allow-missing-config
```

ต้องใส่ `--allow-missing-config` เพราะ branch เก่าไม่มี `.pre-commit-config.yaml` ถ้าไม่ใส่ จะ commit บน branch นั้นไม่ได้

ครั้งแรกที่ hook ทำงานจะดาวน์โหลดและ build betterleaks จึงต้องต่ออินเทอร์เน็ตและใช้เวลาหน่อย

## ทดลองรันเอง

```bash
git add <ไฟล์>
pre-commit run
```

hook อ่านเฉพาะ `git diff --cached` ดังนั้น `pre-commit run --all-files` **ไม่ได้** ตรวจทุกไฟล์
บน Windows ให้รันจาก Git Bash (ใน PowerShell คำว่า `bash` อาจชี้ไปที่ WSL)

ตรวจ commit ใน branch แบบเดียวกับ CI ต้องโหลด binary จากหน้า
[release v2.0.3](https://github.com/betterleaks/betterleaks/releases/tag/v2.0.3) มาก่อน

```bash
cp .betterleaks.toml /tmp/betterleaks.toml
betterleaks git . --revision=origin/main..HEAD --include=merges --config=/tmp/betterleaks.toml --confidence=medium --redact --no-allow-signatures
```

ต้อง copy config ออกนอก repo ก่อน เพราะ betterleaks ไม่สแกนไฟล์ config ที่โหลดอยู่

## เมื่อถูกบล็อก

ดูไฟล์และบรรทัดจากผลที่แสดง (ค่าถูกปิดไว้) ห้าม copy ค่าไปวางใน chat, issue หรือ PR

| กรณี | ต้องทำ |
|---|---|
| key จริง ยังไม่เคย commit | ย้ายค่าไป env หรือไฟล์ที่ `.gitignore` ครอบ แล้ว `git add` ใหม่ |
| key จริง commit แล้วแต่ยังไม่ push | แก้ commit นั้นให้ไม่มีค่าก่อน push (commit ลบทับไม่พอ) |
| key จริง ที่เคย push แล้ว | **rotate ก่อน** แล้วแจ้งเจ้าของ repo การลบไฟล์ไม่พอ เพราะค่ายังอยู่ใน history |
| ค่าปลอมสำหรับเทส หรือจับผิด | ใช้ placeholder เช่น `<TOKEN>` ถ้าทำไม่ได้ให้เพิ่ม allowlist |

อย่าใช้ comment `betterleaks:allow` เพราะ CI ไม่สนใจ comment นี้

## เพิ่ม allowlist

ใช้กับค่าปลอมเท่านั้น sha256 ของรหัสสั้นเดากลับได้ ห้ามใส่ hash ของ key จริง

1. หา hash ของค่าที่ถูกจับ (ไม่รวมเครื่องหมายคำพูด) คำสั่งจะถามค่าแบบไม่แสดงบนจอ จึงไม่ติด shell history

   ```bash
   python -c "import getpass,hashlib; print(hashlib.sha256(getpass.getpass('value: ').encode()).hexdigest())"
   ```

   macOS/Linux ใช้ `python3` ถ้าใช้ Git Bash แล้วคำสั่งค้าง ให้รันใน PowerShell

2. เพิ่มเงื่อนไขใน `filter` ของ `.betterleaks.toml` พร้อม comment บอกเหตุผล

   ```
   || (
       // เหตุผลที่ค่านี้ปลอดภัย
       hash == "<sha256>"
       && path == "<path จาก root ของ repo ใช้ />"
   )
   ```

3. รัน `betterleaks config check .betterleaks.toml` แล้วตรวจซ้ำ

## ข้อจำกัด

- `git commit --no-verify` ข้าม hook ได้ และ clone ที่ไม่ได้ `pre-commit install` จะไม่มี hook จึงมี CI อีกชั้น
- CI ตรวจหลัง push แล้ว ถ้า CI เจอ key จริง ให้ถือว่าหลุดแล้วและ rotate
- ตัวตรวจจับจาก pattern ไม่เจอ secret ได้ทุกแบบ ยังต้องดู diff เองก่อน commit
- hook ไม่ตรวจ `.betterleaks.toml` เพราะ betterleaks ไม่สแกนไฟล์ config ที่โหลดอยู่ key ที่วางในไฟล์นี้ CI เป็นตัวจับ
- PR แก้ `.betterleaks.toml`, `.github/workflows/secret-scan.yml`, `.github/workflows/ci.yml` หรือ `.github/scripts/ci.py` เองได้ และ CI จะใช้ฉบับที่แก้แล้ว จึงต้องรีวิวการแก้ไฟล์เหล่านี้ทุกครั้ง
