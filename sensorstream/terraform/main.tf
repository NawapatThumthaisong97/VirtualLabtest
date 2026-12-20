# ที่เก็บไฟล์ของ Sensorstream: bridge อัป CSV ดิบ ฟังก์ชัน FaaSr อ่าน/เขียนผลกับ log
#
#   terraform init -backend-config="profile=sensorstream"
#   AWS_PROFILE=sensorstream terraform plan
#
# access key ของ sensorstream-edge สร้างด้วย AWS CLI แยก ไม่ให้ secret ไปค้างใน state (ดู README)

terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  # bucket เดียวกับ terraform/ ของห้องแลป แต่คนละไฟล์ state
  backend "s3" {
    bucket       = "vlab-tfstate-568318158381"
    key          = "sensorstream/terraform.tfstate"
    region       = "ap-southeast-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "us-east-1"

  default_tags {
    tags = { Project = "sensorstream" }
  }
}

data "aws_caller_identity" "current" {}

resource "aws_s3_bucket" "data" {
  bucket = "sensorstream-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_public_access_block" "data" {
  bucket                  = aws_s3_bucket.data.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "data" {
  bucket = aws_s3_bucket.data.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "data" {
  bucket = aws_s3_bucket.data.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "data" {
  bucket = aws_s3_bucket.data.id

  rule {
    id     = "raw-7-days"
    status = "Enabled"
    filter {
      prefix = "raw/"
    }
    expiration {
      days = 7
    }
  }

  # FaaSr เขียน log ทุกรอบ (ทุก 5 นาที) เก็บไว้ดูย้อนหลังพอ
  rule {
    id     = "logs-30-days"
    status = "Enabled"
    filter {
      prefix = "FaaSrLog/"
    }
    expiration {
      days = 30
    }
  }

  rule {
    id     = "abort-incomplete-uploads"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# user ที่ VM ใช้: bridge อัป CSV และฟังก์ชัน FaaSr อ่าน/เขียน (FaaSr ใช้ HeadBucket จึงต้องมี ListBucket)
resource "aws_iam_user" "edge" {
  name          = "sensorstream-edge"
  force_destroy = true # ลบ access key ที่สร้างนอก Terraform ไปด้วยตอน destroy
}

resource "aws_iam_user_policy" "edge" {
  name = "sensorstream-bucket"
  user = aws_iam_user.edge.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:ListBucket"]
        Resource = aws_s3_bucket.data.arn
      },
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = "${aws_s3_bucket.data.arn}/*"
      },
      {
        # ฟังก์ชันบน OpenWhisk / Lambda ใช้ key นี้สั่งฟังก์ชันถัดไป ของทุก stack (sensorstream-<slug>-*)
        Effect   = "Allow"
        Action   = ["lambda:InvokeFunction"]
        Resource = "arn:aws:lambda:us-east-1:${data.aws_caller_identity.current.account_id}:function:sensorstream-*"
      },
    ]
  })
}

output "bucket" {
  value = aws_s3_bucket.data.bucket
}
