# vlab push: ส่ง key เข้าเครื่องของตัวเอง

เอกสารนี้อธิบายว่าออกแบบไว้ยังไงและเพราะอะไร วิธีใช้และคำสั่งทั้งหมดอยู่ที่ [VLAB_GUIDE.md](VLAB_GUIDE.md) ส่วน v1 อยู่ที่ [vlab-key-archive.md](vlab-key-archive.md)

| ส่วน | สถานะ (30 ธ.ค. 2026) |
|---|---|
| `vlab push` | ใช้ได้ ส่ง key จริงเข้าเว็บ VM แล้ว ส่วน master ลองด้วย key ปลอมในแอปทดสอบ ยังไม่เคยส่งเข้า SkyPilot จริง |
| Ansible อ่าน key จาก vlab | เทสแล้ว ยังไม่ได้รันกับเครื่องจริง |
| `vlab status` | ยังไม่ทำ |
| `vlab console` | ใช้ได้ ลองกับเครื่องจริง 4 เครื่องแล้ว |
| `push` เข้า `register` | ยังไม่ทำ |

## ทำไมถึงทำ

ทีมเราไม่มีเครื่องกลาง แต่ละคนมี infrastructure ของตัวเอง v1 ทำให้ทุกคนดึง key ล่าสุดได้แล้ว แต่ยังเหลือ 2 ปัญหา:

1. **เครื่องจำ key ตัวเก่าไว้** webserver ฝังใน container ส่วน master ฝังใน Secret ของ k3s เปลี่ยนในตู้แล้วเครื่องไม่เปลี่ยนตาม ต้องเข้าไปแก้ทีละเครื่อง
2. **ไม่รู้ว่าปิดตัวเก่าได้หรือยัง** ปิดเร็วไปก็มีคนพัง

เป้าหมาย: เปลี่ยน key ครั้งหนึ่ง แต่ละคนรันคำสั่งเดียวจาก laptop แล้วรู้ว่าเมื่อไหร่ปิดตัวเก่าได้

## ภาพรวม

![ขั้นตอนการเปลี่ยน key](vlab-key-flow.png)

`set` คือเก็บเข้าตู้ ส่วน `push` คือเอาไปใส่เครื่อง ถ้า laptop ปิดอยู่ เครื่องยังทำงานต่อด้วย key ที่ฝังไว้

## key กลาง กับ key ของแต่ละคน

![key กลางกับ key เฉพาะเครื่อง](vlab-key-layers.png)

| ไฟล์ใน `vlab-keys` | เก็บอะไร | ใครเปิดได้ |
|---|---|---|
| `dev.env` | key ที่ใช้ด้วยกัน เช่น AWS (IAM), R2 | ทุกคนในทีม |
| `<ชื่อคน>.env` | key ที่ผูกกับเครื่องของคนนั้น เช่น Cloudflare tunnel | เจ้าของ |

**เลือกไฟล์ยังไง:** ถ้าสองคนใช้ตัวเดียวกันพร้อมกันแล้วไม่ตีกัน ใส่ `dev` ถ้าตีกัน ใส่ไฟล์ของตัวเอง

tunnel ต้องแยก เพราะ token เดียวกันบนสองเครื่องคือ tunnel เดียว Cloudflare อาจส่งงานของคนหนึ่งไปเข้าเครื่องของอีกคน

**ชื่อซ้ำกันทั้งสองไฟล์ = หยุดและบอกชื่อที่ซ้ำ** ไม่ให้ไฟล์ไหนชนะเงียบๆ เพราะเปลี่ยนตัวกลางแล้วเครื่องจะค้างตัวเก่าโดยไม่มีใครรู้

## รายการเครื่อง

`machines/<ชื่อคน>.yaml` ใน `vlab-keys` บอกว่าเครื่องไหนต้องใช้ key ชื่ออะไร มีแค่ชื่อ ไม่มีค่า key

```yaml
r2_bucket: https://<account-id>.r2.cloudflarestorage.com/vlab-1   # ใช้ลอง key ของ R2 ก่อนส่ง
machines:
  webserver:
    ssh: web@webserver
    type: compose
    folder: /opt/web-service
    files: [docker-compose.prod.yml, docker-compose.vlab.yml]
    service: backend
    keys: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY]

  master:
    ssh: user@master
    type: k8s-secret
    secrets:
      - name: skypilot/aws-credentials
        restart: deploy/skypilot-api-api-server
        keys:
          AWS_ACCESS_KEY_ID: aws_access_key_id
          AWS_SECRET_ACCESS_KEY: aws_secret_access_key
      - name: skypilot-ingress/cloudflare-tunnel-token
        restart: deploy/cloudflare-tunnel
        keys:
          CLOUDFLARE_TUNNEL_TOKEN: token
```

รองรับแค่ 2 แบบ คือ `compose` และ `k8s-secret` ซึ่งพอสำหรับเครื่องที่มีตอนนี้

ใครเขียน repo นี้ได้ก็แก้รายการเครื่องของคนอื่นได้ แล้วหลอกให้ push ไปผิดที่ จึงต้องจำรายการที่ยืนยันล่าสุดไว้ใน laptop ถ้าไฟล์เปลี่ยนให้แสดงจุดที่ต่างและถามก่อนส่ง

## คำสั่ง

### `vlab push`

```
$ vlab push
VIRTUAL LAB  Key Archive
✓ Pulled the latest keys (dev, pete)
✓ New keys work: AWS, Cloudflare R2

Will change:
  webserver   AWS ...HCX3 -> ...QHBC    restart backend
  master      AWS ...HCX3 -> ...QHBC    restart skypilot-api-api-server
Continue? [y/N] y

✓ webserver   updated, backend is ready
✓ master      updated, skypilot-api-api-server is ready
```

ลำดับการทำงาน:

1. ดึง key ล่าสุด ถ้าต่อเน็ตไม่ได้ให้หยุด ไม่ push จากสำเนาเก่า
2. ถามเจ้าของ key ว่าตัวใหม่ใช้ได้จริง ถ้าตายให้หยุดก่อนแตะเครื่อง
3. เทียบกับของในเครื่อง ตรงกันแล้วให้ข้าม ไม่ restart ฟรี
4. แสดงสิ่งที่จะเปลี่ยน แล้วถาม
5. ทำทีละเครื่อง: เขียน, เปิดแอปใหม่, รอจนแอปพร้อม
6. เครื่องไหนแอปไม่ขึ้น ให้ใส่ key ตัวเดิมคืนเอง แล้วหยุด ไม่ไปเครื่องถัดไป

เครื่องที่ปิดอยู่ให้ข้ามและบอกว่ายังเป็นตัวเก่า รันซ้ำทีหลังได้

`vlab push webserver` ส่งแค่เครื่องเดียว ส่วน `vlab push --dry-run` ดูอย่างเดียว ไม่ส่ง

### `vlab status` (ยังไม่ทำ)

```
$ vlab status
KEY     LATEST    PETE        PANUPONG
AWS     ...QHBC   ✓ all       ✗ master still uses ...HCX3
R2      ...00d3   ✓ all       ✓ all

Do not turn off AWS ...HCX3 yet.
```

**ข้อนี้ต้องมี เพราะไม่มีเครื่องกลาง** Console ของแต่ละคนเห็นแค่เครื่องตัวเอง จึงตอบไม่ได้ว่า "ครบทุกคนหรือยัง"

ใช้ GitHub เป็นที่กลางเหมือนเดิม: `push` ที่สำเร็จจะเขียนใบรับใน `status/<ชื่อคน>.yaml` มีชื่อเครื่อง ชื่อ key, 4 ตัวท้ายของ key ID และเวลา

- ใบรับบอกว่า "ส่งครั้งล่าสุดคือตัวไหน" ไม่ใช่สถานะสด คนที่ไม่เคย push ให้ขึ้นว่าไม่รู้ ห้ามนับว่าครบ
- key ที่ไม่มี ID เช่น token ของ tunnel ให้โชว์เวลาที่ส่งแทน ห้ามโชว์ท้ายของค่าลับ

## Console: หน้า Infrastructure key (`vlab console`)

ดูอย่างเดียว setup และการเปลี่ยน key อยู่ใน CLI ทั้งหมด หน้าตาตาม prototype (`docs/key-management.zip`)

| สถานะ | แปลว่า |
|---|---|
| Active | เจ้าของ key ตอบรับ และเป็นตัวล่าสุด |
| Deprecated | ยังใช้ได้ แต่ไม่ใช่ตัวล่าสุด ให้รัน `vlab push` |
| Dead | เจ้าของ key ไม่รับ |
| Can't check | เครื่องปิด ต่อไม่ติด หรือนาฬิกาเพี้ยน ห้ามสรุปว่า key ตาย |

- เปิดที่ localhost ของแต่ละคน เห็นเครื่องของตัวเองตาม `machines/<ชื่อคน>.yaml` เดิมคิดจะทำเป็นหน้าในเว็บหลัก แต่ต้องมี login, API และโปรแกรมบนทุกเครื่อง ไม่คุ้มกับทีมที่ไม่มีเครื่องกลาง
- ssh ไปให้แต่ละเครื่องลอง key ที่ตัวเองถืออยู่ แล้วตอบแค่ผล, sha256 และ 4 ตัวท้ายของ key ID ไม่มีค่า key กลับมา
- `vlab machines add` เข้าไปดูเครื่องแล้วเขียนไฟล์นี้ให้ เจ้าของตอบแค่ชื่อกับ ssh และยืนยันก่อนบันทึก เพราะ Tailscale บอกไม่ได้ครบว่าเครื่องไหนของใคร
- `watch` คือดูอย่างเดียว: `tunnel`, `registry-push`, `ecr-sync`
- รับเฉพาะคำขอจาก localhost และจะไม่ ssh ไปเครื่องที่เจ้าของยังไม่ยืนยัน
- ยังไม่เห็นเครื่องของเพื่อน ต้องรอใบรับของ `vlab status`

## ความปลอดภัย

- ค่า key ส่งผ่าน stdin ของ ssh เท่านั้น ไม่อยู่ใน argument, ไฟล์ชั่วคราว, log หรือข้อความ error
- เครื่องได้เฉพาะ key ที่อยู่ในรายการของมัน
- เครื่องปลายทางไม่ต้องมีกุญแจเปิดตู้ เครื่องโดนเจาะก็ได้ไปแค่ key ที่มันใช้
- หลัง `push` ใช้ได้แล้ว ให้ถอน `vm-web` ออกจากคนที่ไขได้

**ที่กันไม่ได้:** คนในทีมเห็น key ทุกตัวใน `dev` ถ้าหลุดจากใครคนหนึ่ง ทุกคนต้องเปลี่ยนตาม

## Ansible ต้องไม่ทับกลับ

เดิม Ansible มี key ชุดของตัวเองใน `group_vars/all.yml` รันเมื่อไหร่ก็เขียนตัวเก่าทับทันที ตอนนี้ key ของ AWS กับ R2 อ่านจาก vlab แทน:

```bash
vlab run dev -- ansible-playbook site.yml
```

ถ้าลืมรันผ่าน vlab `site.yml` จะหยุดก่อนแตะเครื่องไหน ใครมี `all.yml` อยู่ก่อนต้องแก้ 4 บรรทัดตาม `all.yml.example`

## ขั้นที่ทำ

1. ✅ ไฟล์ key ของแต่ละคน และการหยุดเมื่อชื่อซ้ำ
2. ✅ อ่านรายการเครื่อง และเทียบว่าอะไรจะเปลี่ยน
3. ✅ `push` แบบ `k8s-secret`
4. ✅ `push` แบบ `compose`
5. ใบรับ และ `vlab status`
6. ✅ Ansible อ่านจาก vlab
7. ✅ `vlab console` แยกเป็นอีก PR

## เสร็จเมื่อ

1. เปลี่ยน key ใน `dev` แล้ว `vlab push` ครั้งเดียว master กับ webserver ใช้ตัวใหม่ทั้งคู่
2. key ใหม่ใช้ไม่ได้ ไม่มีเครื่องไหนถูกแตะ
3. เครื่องหนึ่งปิดอยู่ อีกเครื่องได้ key ใหม่ และ `vlab status` บอกว่ายังไม่ครบ
4. ชื่อซ้ำใน `dev` กับไฟล์ส่วนตัว คำสั่งหยุดและบอกชื่อ
5. อีกคนไขไฟล์ส่วนตัวไม่ได้
6. ค้นค่า key ใน argument, log และ repo แล้วไม่เจอ
7. ลองกับ master และ webserver จริง ไม่ใช่แค่ตัวแทน

## ที่ตัดสินใจไว้

| เรื่อง | เลือก | เพราะ |
|---|---|---|
| ชื่อซ้ำกันสองไฟล์ | หยุดและบอก | ของส่วนตัวชนะเงียบๆ จะทำให้ค้างตัวเก่า |
| ใบรับอยู่ที่ไหน | ใน `vlab-keys` | ไม่มีเครื่องกลาง และ GitHub เปิดตลอด |
| ปิด key ตัวเก่า | คนปิดเอง vlab แค่บอกว่าปิดได้ | ปิดผิดแล้วพังทั้งทีม และ vlab ไม่ต้องถือสิทธิ์จัดการ IAM |
| `register` | ยังไม่รวมรอบแรก | ใช้ key แยกของ ECR sync ซึ่งเก็บเป็นไฟล์ของ root ต้องทำการส่งแบบที่สาม |
