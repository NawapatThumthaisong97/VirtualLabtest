# syntax=docker/dockerfile:1
# image R ของ FaaSr สำหรับ AWS Lambda
#
# FaaSr ไม่มี image Lambda แบบสาธารณะ (ของเขาอยู่ใน ECR ส่วนตัว) จึง build เองตามสูตร
# faas_specific/aws-lambda.Dockerfile ของ FaaSr-Docker แต่ล็อกทุกชิ้นให้ตรงกับ
# faasr/openwhisk-r:2.1.0 ที่รันอยู่บน VM: base เดียวกัน, faasr_entry.py ตัวเดียวกัน,
# FaaSr-Backend commit เดียวกับ tag 2.1.0

FROM faasr/base-r:2.1.0@sha256:806fcfad6672583af792780abff633f7649233c1c05f56544b3c98bb684ae8aa

ENV FAASR_PLATFORM=lambda
WORKDIR /var/task

# FaaSr-Docker commit 0c45beb ตรงกับ /action/exec ใน faasr/openwhisk-r:2.1.0 (sha256 เดียวกัน)
ADD --checksum=sha256:eede60837db5a3c603836da80f6cf9646a14e5d76096a8bd259321ffd54ba02e \
    https://raw.githubusercontent.com/FaaSr/FaaSr-Docker/0c45beb0f1c7615ba1bf870fbbd68d05e039c0d7/faas_specific/faasr_entry.py \
    ./faasr_entry.py
COPY sensorstream_entry.py ./
RUN chmod 644 faasr_entry.py sensorstream_entry.py

# FaaSr-Backend tag 2.1.0 = commit f17f58f (FaaSr_py 0.1.13)
RUN pip install --no-cache-dir \
    awslambdaric==4.0.1 \
    "FaaSr_py @ git+https://github.com/FaaSr/FaaSr-Backend.git@f17f58f86e9dff9baa1a345e727ff555151cc645"

# ตั้งหลัง pip เพราะ pip.conf ของ base อยู่ใน /root
# Lambda รันด้วย user ที่เขียนได้แค่ /tmp ให้ R ใช้ /tmp เป็น home
ENV HOME=/tmp

ENTRYPOINT ["python3", "-m", "awslambdaric"]
# แยก process ต่อการเรียก กันของค้างข้ามรอบใน FaaSr (ดู sensorstream_entry.py)
CMD ["sensorstream_entry.handler"]
