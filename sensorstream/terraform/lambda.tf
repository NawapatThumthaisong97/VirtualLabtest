# summarize รันบน Lambda (report ย้ายไป GitHub Actions แล้ว ดู actions/): image R ของ FaaSr ที่ build เองแล้ว push ขึ้น ECR (ดู lambda/build.sh)
#
# สร้างสองจังหวะ เพราะ Lambda ต้องมี image อยู่ใน ECR ก่อน
#   1) terraform apply -var lambda_image_tag= -target=aws_ecr_repository.lambda
#   2) ../lambda/build.sh <tag> แล้วแก้ default ของ lambda_image_tag เป็น <tag> แล้ว terraform apply
#
# secret GH_PAT ใน Secrets Manager สร้างด้วย AWS CLI แยก ไม่ให้ค่าไปค้างใน state (ดู README)

variable "lambda_image_tag" {
  description = "tag ของ image ใน ECR ที่ Lambda ใช้ ตั้งเป็นค่าว่างตอนสร้าง ECR ครั้งแรก"
  type        = string
  default     = "2.1.0-2"
}

variable "lambda_memory_mb" {
  description = "RAM ของ Lambda ใช้จริงราว 260 MB (วัดจาก CloudWatch 2026-12-18)"
  type        = number
  default     = 512
}

locals {
  workflow_name    = "sensorstream-bear" # ต้องตรงกับ WorkflowName ใน workflows/*.json
  lambda_actions   = toset(["summarize"])
  lambda_functions = { for a in local.lambda_actions : a => "${local.workflow_name}-${a}" }
  lambda_enabled   = var.lambda_image_tag != ""
}

resource "aws_ecr_repository" "lambda" {
  name                 = "sensorstream-faasr-lambda"
  image_tag_mutability = "IMMUTABLE"
  force_delete         = true # terraform destroy ลบ image ไปด้วย

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "lambda" {
  repository = aws_ecr_repository.lambda.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "เก็บแค่ 2 ตัวล่าสุด (ตัวที่ใช้กับตัวก่อนหน้าไว้ถอยกลับ)"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 2
      }
      action = { type = "expire" }
    }]
  })
}

# Lambda ใช้ role นี้แค่ดึง GH_PAT กับเขียน log ของตัวเอง ส่วน S3 ใช้ key ที่ส่งมากับคำสั่งเรียก
resource "aws_iam_role" "lambda" {
  name = "sensorstream-lambda"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_cloudwatch_log_group" "lambda" {
  for_each          = local.lambda_functions
  name              = "/aws/lambda/${each.value}"
  retention_in_days = 14
}

resource "aws_iam_role_policy" "lambda" {
  name = "sensorstream-lambda"
  role = aws_iam_role.lambda.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        # ทุก stack (Lambda ที่ backend สร้างชื่อ sensorstream-<slug>-<action> ใช้ role นี้ร่วมกัน)
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "arn:aws:logs:us-east-1:${data.aws_caller_identity.current.account_id}:log-group:/aws/lambda/sensorstream-*:*"
      },
      {
        # FaaSr บน Lambda อ่าน secret ชื่อ GH_PAT ทุกครั้ง (ชื่อตายตัวในโค้ด FaaSr)
        Effect   = "Allow"
        Action   = ["secretsmanager:GetSecretValue"]
        Resource = "arn:aws:secretsmanager:us-east-1:${data.aws_caller_identity.current.account_id}:secret:GH_PAT-*"
      },
    ]
  })
}

data "aws_ecr_image" "lambda" {
  count           = local.lambda_enabled ? 1 : 0
  repository_name = aws_ecr_repository.lambda.name
  image_tag       = var.lambda_image_tag
}

resource "aws_lambda_function" "faasr" {
  for_each      = local.lambda_enabled ? local.lambda_functions : {}
  function_name = each.value
  role          = aws_iam_role.lambda.arn
  package_type  = "Image"
  # อ้างด้วย digest: push tag ใหม่แล้ว apply Lambda จะเปลี่ยนตามแน่นอน
  image_uri     = "${aws_ecr_repository.lambda.repository_url}@${data.aws_ecr_image.lambda[0].image_digest}"
  architectures = ["x86_64"]
  memory_size   = var.lambda_memory_mb
  timeout       = 300

  depends_on = [aws_cloudwatch_log_group.lambda, aws_iam_role_policy.lambda]
}

# FaaSr เรียกแบบ async: ถ้าล้มไม่ต้องลองซ้ำ รอบถัดไปใน 5 นาทีสรุปใหม่ทั้งวันอยู่แล้ว
resource "aws_lambda_function_event_invoke_config" "faasr" {
  for_each                     = aws_lambda_function.faasr
  function_name                = each.value.function_name
  maximum_retry_attempts       = 0
  maximum_event_age_in_seconds = 600
}

output "lambda_repository_url" {
  value = aws_ecr_repository.lambda.repository_url
}

output "lambda_functions" {
  value = [for f in aws_lambda_function.faasr : f.function_name]
}
