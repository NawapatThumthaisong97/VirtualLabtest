<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/virtual-lab-logo-white.svg">
    <img src="assets/virtual-lab-logo-black.svg" alt="Virtual Lab" width="420">
  </picture>
</p>

<p align="center"><em>Virtual lab infrastructure for hands-on cloud engineering</em></p>

## ภาพรวมโปรเจกต์

**Virtual Lab** คือแพลตฟอร์มห้องปฏิบัติการเสมือนสำหรับการเรียนรู้ ของนึกศึกษา
ภายใต้สภาพแวดล้อมใดๆก็ได้ นักศึกษาสามารถทำ Lab ของอาจาร์ย, รัน AI Jobs และทดลองใน Sandbox
บนโครงสร้างพื้นฐานจริง โดยระบบจัดการ workload ผ่าน Kubernetes Cluster
ที่ผสมทรัพยากรระหว่างเครื่อง local และ cloud พร้อม Docker Private Registry
และ Persistent Storage (Cloudflare R2) สำหรับเก็บ image และข้อมูลถาวร

<img width="3958" height="1892" alt="Frame 2 (1)" src="https://github.com/user-attachments/assets/a651bc9a-e31e-481c-b204-a7b0ba78e2c7" />

ก่อน commit ครั้งแรก ให้ติดตั้งตัวตรวจ secret ตาม [docs/SECRET_SCANNING.md](docs/SECRET_SCANNING.md)
