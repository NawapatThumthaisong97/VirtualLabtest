# Create R2 Bucket (ข้ามเมื่อ manage_bucket = false: ใช้ bucket ที่มีอยู่แล้ว)
resource "cloudflare_r2_bucket" "test_bucket" {
  count      = var.manage_bucket ? 1 : 0
  account_id = var.cloudflare_account_id
  name       = var.bucket_name
  location   = "apac"
}

# Configure the CORS Policy for Bucket
# เขียนทับ CORS ทั้งชุดของ bucket จึงข้ามเมื่อใช้ bucket ที่ตั้ง CORS ไว้เองแล้ว
resource "cloudflare_r2_bucket_cors" "upload_bucket_cors" {
  count       = var.manage_bucket ? 1 : 0
  account_id  = var.cloudflare_account_id
  bucket_name = cloudflare_r2_bucket.test_bucket[0].name

  rules = [{
    id = "AllowReactViteAndRegistryClient"
    allowed = {

      methods = ["PUT", "GET", "HEAD", "DELETE"]
      origins = concat(
        ["http://localhost:5173", "http://localhost:3000"],
        var.app_domain != "" ? ["https://${var.app_domain}"] : []
      )
      headers = ["*"]
    }

    expose_headers  = ["ETag"]
    max_age_seconds = 3600
  }]
}
