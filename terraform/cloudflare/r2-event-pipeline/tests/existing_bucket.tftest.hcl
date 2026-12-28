# terraform test — ใช้ provider ปลอม ไม่ต่อ Cloudflare จริง
mock_provider "cloudflare" {}

variables {
  cloudflare_api_token  = "fake"
  cloudflare_account_id = "fake-account"
  webhook_url           = "https://hook.example.invalid/api/webhook/upload-trigger"
  webhook_secret        = "fake"
}

run "existing_bucket_is_not_touched" {
  command = plan
  variables {
    bucket_name   = "vlab-1"
    manage_bucket = false
  }
  assert {
    condition     = length(cloudflare_r2_bucket.test_bucket) == 0 && length(cloudflare_r2_bucket_cors.upload_bucket_cors) == 0
    error_message = "ต้องไม่สร้าง bucket และไม่แตะ CORS"
  }
  assert {
    condition     = cloudflare_r2_bucket_event_notification.bucket_trigger.bucket_name == "vlab-1"
    error_message = "event ต้องผูกกับ bucket ที่มีอยู่"
  }
}

run "default_still_creates_bucket" {
  command = plan
  assert {
    condition     = length(cloudflare_r2_bucket.test_bucket) == 1 && length(cloudflare_r2_bucket_cors.upload_bucket_cors) == 1
    error_message = "ค่าเริ่มต้นต้องเหมือนเดิม"
  }
}
