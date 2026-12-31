<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/virtual-lab-logo-white.svg">
    <img src="assets/virtual-lab-logo-black.svg" alt="Virtual Lab" width="420">
  </picture>
</p>

<p align="center"><em>Virtual lab infrastructure for hands-on cloud engineering</em></p>

## ภาพรวมโปรเจกต์

**Virtual Lab** คือแพลตฟอร์มห้องปฏิบัติการเสมือนสำหรับการเรียนรู้ของนักศึกษา
ไม่ว่าจะเรียนอยู่ในห้องแลปหรือที่บ้าน นักศึกษาสามารถทำ Lab ของอาจารย์, ทำงานกับอุปกรณ์ IoT
และทดลองใน Sandbox บนโครงสร้างพื้นฐานจริง โดยระบบจัดการ workload ผ่าน Kubernetes Cluster
บนเครื่องในห้องแลป และขยายไปใช้ AWS Cloud เมื่อเรียนจากที่อื่น พร้อม Docker Private Registry
และ Persistent Storage (Cloudflare R2) สำหรับเก็บ image และข้อมูลถาวร

บนโครงสร้างนี้มีบริการหลัก 2 ตัว คือ **Laboratory** สำหรับทำ Lab และ **Sensorstream** สำหรับงาน IoT
ส่วนทีมพัฒนามี **Security** ไว้เฝ้าระวังความปลอดภัย, **Key Archive** ไว้แชร์ key แบบเข้ารหัส
และ **Developer Console** ไว้ดูว่าเครื่องไหนถือ key อะไรและยังใช้ได้ไหม
พร้อมความต้องการที่จะขยายขอบเขตของ services ให้มากขึ้น ตามความตั้งใจขององค์กรของเรา

<p align="center">
  <img src="assets/architecture.png" alt="โครงสร้างของ Virtual Lab แบ่งเป็นชั้น: Lab Work, IoT และ Sandbox, เว็บ Virtual Lab, Kubernetes Cluster, AWS Cloud, Storage, Application services และ Platform services" width="720">
</p>

ก่อน commit ครั้งแรก ให้ติดตั้งตัวตรวจ secret ตาม [docs/SECRET_SCANNING.md](docs/SECRET_SCANNING.md)
