#!/usr/bin/env bash
# build image Lambda บน ThinkPad แล้ว push ขึ้น ECR
#   ./build.sh <tag>          เช่น ./build.sh 2.1.0-1  (ECR ตั้งเป็น IMMUTABLE ใช้ tag ซ้ำไม่ได้)
#   ./build.sh <tag> --no-push  build อย่างเดียว ไว้เทสในเครื่อง
set -euo pipefail

tag="${1:?ใส่ tag เช่น 2.1.0-1}"
push="${2:-}"
profile="${AWS_PROFILE:-sensorstream}"
region="us-east-1"
repo="sensorstream-faasr-lambda"
cd "$(dirname "$0")"

local_image="$repo:$tag"
# --provenance=false: Lambda ไม่รับ image ที่มี attestation แนบเป็น manifest list
docker buildx build --platform linux/amd64 --provenance=false --load -t "$local_image" .

if [ "$push" = "--no-push" ]; then
  echo "build แล้ว: $local_image"
  exit 0
fi

url="$(aws ecr describe-repositories --profile "$profile" --region "$region" \
  --repository-names "$repo" --query 'repositories[0].repositoryUri' --output text)"
aws ecr get-login-password --profile "$profile" --region "$region" \
  | docker login --username AWS --password-stdin "${url%%/*}"
docker tag "$local_image" "$url:$tag"
docker push "$url:$tag"
docker logout "${url%%/*}" >/dev/null
echo "push แล้ว: $url:$tag"
