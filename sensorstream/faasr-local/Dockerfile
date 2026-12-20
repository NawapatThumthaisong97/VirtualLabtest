FROM rocker/r-ver:4.5.3

# V8 ต้องใช้ libnode ถ้าขาด faasr_test จะข้ามการตรวจ schema ไปเงียบๆ
RUN apt-get update && apt-get install -y --no-install-recommends libnode109 && rm -rf /var/lib/apt/lists/*
RUN install2.r --error --skipinstalled jsonlite cli uuid jsonvalidate \
 && Rscript -e 'install.packages("https://cran.r-project.org/src/contrib/FaaSr_2.0.0.tar.gz", repos = NULL)' \
 && Rscript -e 'library(V8); stopifnot(packageVersion("FaaSr") == "2.0.0")'

# schema ของ FaaSr ล็อกไว้ที่ commit นี้ ตอนรันไม่ต่อเน็ต แพ็กเกจจะใช้ไฟล์นี้แทน
ADD --chmod=644 --checksum=sha256:bd074ebc40ac575f522096ea9cbfe2cbe79ec8f0d8498c113759573e3aa843bb \
    https://raw.githubusercontent.com/FaaSr/FaaSr-Backend/f17f58f86e9dff9baa1a345e727ff555151cc645/FaaSr_py/FaaSr.schema.json \
    /opt/schema.json
COPY --chmod=755 entrypoint.sh /entrypoint.sh
ENTRYPOINT ["/entrypoint.sh"]
