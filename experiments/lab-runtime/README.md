# lab-runtime: lab ควรรันบน gVisor (runsc) แทน runc ไหม

**คำตอบ (2026-12-24): ยังไม่ควร** runsc กันการหลุดออกจาก container ได้ดีกว่ามาก แต่งานจริงใน lab ช้าลง 1.5–3 เท่า เกินเกณฑ์ที่ตั้งไว้ก่อนวัด
ทางที่คุ้มกว่าตอนนี้คือ runc + seccomp + user namespace (`hostUsers: false`) ซึ่งเร็วเท่า runc เดิม

โจทย์: นักศึกษาหรือ image ที่ไม่หวังดีหลุดออกจาก container แล้วยึดเครื่องแลป

## ตัวเทียบ

| ชื่อ | คืออะไร |
|---|---|
| `runc` | แบบที่ใช้อยู่ |
| `runc-hard` | ไม่มี token ของ K8s + seccomp `RuntimeDefault` |
| `runc-userns` | `runc-hard` + `hostUsers: false` root ใน lab ไม่ใช่ root ของเครื่อง |
| `runsc` | `runc-hard` + gVisor มี kernel จำลองกั้นระหว่าง lab กับ kernel ของเครื่อง |

## ผลเทียบเกณฑ์

| เกณฑ์ (ตั้งก่อนวัด) | runsc | ผ่าน |
|---|---|---|
| lab เดิมใช้ได้ทุกตัว | เปิดได้ครบ 6 ตัว แต่ `sudo` ใช้ไม่ได้จนกว่าจะตั้ง `allow-suid` | ✅ มีเงื่อนไข |
| เปิด lab ช้าลงไม่เกิน 3 วิ | 4 ใน 6 ตัวช้าลงไม่เกิน ~1 วิ, code-server +3.2 วิ, MySQL +15 วิ | ❌ |
| งานจริงช้าลงไม่เกิน 30% | ส่วนใหญ่ช้าลง 1.5–3 เท่า ดูตารางถัดไป | ❌ |
| RAM เพิ่มไม่เกิน 100 MB | ตอนเปิด +13 ถึง +41 MB, Node หลัง `npm ci` +182 MB | ❌ เฉพาะ Node |
| กันการหลุดดีกว่า runc แบบเสริม | เรียก kernel จริง 36 ชนิดคำสั่ง เทียบกับ ~301 | ✅ |

### งานจริง (วินาที, ค่ากลางของ 3 รอบ น้อย = ดี)

| งาน | runc | runc-hard | runc-userns | runsc |
|---|---|---|---|---|
| Java: `javac` 201 ไฟล์ | 1.63 | 2.13 | 2.14 | **5.09** |
| Java: รันโปรแกรม | 1.11 | 0.88 | 0.87 | 1.76 |
| Node: `npm ci` (express, vite, typescript) | 2.30 | 2.22 | 2.15 | **5.37** |
| Node: `tsc` | 2.92 | 2.95 | 2.75 | 5.28 |
| R: ติดตั้ง package จาก source | 8.52 | 7.54 | 8.16 | **20.24** |
| R: `lm` + `solve` | 1.82 | 1.77 | 2.04 | 4.33 |
| MySQL: insert 500 ครั้ง | 6.81 | 6.35 | 6.75 | 8.91 |
| MySQL: query | 1.42 | 1.37 | 1.29 | 1.71 |
| code-server: `git` 300 ไฟล์ | 0.57 | 0.45 | 0.40 | 0.85 |
| code-server: เปิด shell 100 ครั้ง | 0.88 | 0.83 | 1.42 | **8.54** |
| music-lab: เขียนอ่าน 1,500 ไฟล์ | 0.39 | 0.44 | 0.47 | 1.40 |

ต่างกันไม่เกิน ~0.5 วิ ระหว่าง runc 3 แบบถือเป็นความแกว่งของเครื่อง
runsc ช้าตรงงานที่เปิด process ใหม่หรือแตะไฟล์เล็กจำนวนมาก ซึ่งคือสิ่งที่ lab เขียนโปรแกรมทำตลอด

### กันการหลุด (`probe.c` ไม่โจมตี แค่ถามว่าคำสั่งไปถึงไหน)

| | runc | runc-hard | runc-userns | runsc |
|---|---|---|---|---|
| คำสั่งของ kernel จริงที่ถูกเรียก (ชนิด) | 352 | 301 | 301 | **36** |
| อ่าน token ของ K8s ได้ | ได้ | ไม่ได้ | ไม่ได้ | ไม่ได้ |
| สร้าง user namespace, `io_uring`, `keyctl` | ได้ | ไม่ได้ | ไม่ได้ | ไม่ได้ |
| process บนเครื่องจริงเป็น root | ใช่ | ใช่ | **ไม่** | ใช่ แต่อยู่หลัง kernel จำลอง |

`runc-userns` ไม่ได้ลดจำนวนคำสั่งที่ไปถึง kernel ถ้า kernel มีช่องโหว่ยังเสี่ยงอยู่ แต่ถ้าหลุดออกมาได้จะไม่ได้เป็น root ของเครื่อง

## ปรับ runsc แล้วไม่ช่วย

- `platform = "kvm"`: `npm ci` ช้าลงอีกเป็น 14.6 วิ เอกสาร gVisor ก็บอกว่า `kvm` เหมาะกับเครื่องจริงที่ไม่ใช่ VM เท่านั้น
- `host-settings = "adjust"`: ไม่เร็วขึ้น

## สิ่งที่ยังไม่รู้

- **วัดบน VM ซ้อนหลายชั้น** (worker 4 CPU / 4 GB ใน Linux ชั่วคราวบน Windows) gVisor เสียเปรียบกว่าปกติในสภาพแบบนี้ ตัวเลขบนเครื่องแลปจริงอาจดีกว่า ต้องวัดซ้ำก่อนปิดประเด็นถาวร
- Kata ไม่ได้วัด
- Falco มองไม่เห็นคำสั่งข้างใน lab ที่รันบน runsc (gVisor รับไว้เอง) ถ้าเปิดใช้ในอนาคตต้องยอมรับข้อนี้

## วัดซ้ำ

ใช้ cluster ทดลองเท่านั้น สคริปต์ใช้ hostPort และกิน CPU เต็มเครื่อง ผลที่ได้แต่ละรอบอยู่ใน [results/](results/)

1. ลง gVisor `20261224.0` บน worker, ลงทะเบียน runtime `runsc` กับ containerd และสร้าง RuntimeClass `gvisor` ใน `runsc.toml` ใส่ `systemd-cgroup = "true"` และ `allow-suid = "true"`
2. push image ใน `IMAGES` ของ [bench.py](bench.py) เข้า registry ของ cluster และ pull ลง worker ให้ครบก่อน
3. ลง `bpftrace` บน worker แล้ว build ตัวตรวจ: `gcc -static -O1 -o probe probe.c`
4. รันทีละคำสั่ง ห้ามขนาน:

```bash
export REGISTRY=<ip>:5001 NODE=<worker> NODE_SSH="ssh <user>@<worker>"
python3 bench.py probe    # ~4 นาที
python3 bench.py work     # ~15 นาที
python3 bench.py start    # ~15 นาที
```
