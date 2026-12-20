#!/bin/sh
# faasr_test ล้าง faasr_data/files ทุกครั้ง จึงรันในโฟลเดอร์ชั่วคราวแล้วคัดลอกผลออกไปที่ /out
set -eu
cd "$(mktemp -d)"
if [ "${1:-}" = test ]; then
  FUNCTIONS_DIR=/functions exec Rscript /functions/test_functions.R
fi
mkdir -p faasr_data/functions
cp /functions/fetch_data.R /functions/summarize.R /functions/report.R faasr_data/functions/
cp /opt/schema.json schema.json
Rscript -e 'library(FaaSr); faasr_test("/workflow.json")'
cat faasr_data/logs/*.log
cp -r faasr_data/files/. /out/
