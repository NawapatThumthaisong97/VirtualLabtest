# user ที่ backend บน VM เว็บใช้สร้าง / ลบของของแต่ละ stack (docs/SENSORSTREAM_PHASE4_INFRA.md)
# access key สร้างด้วย AWS CLI แยก ไม่ให้ secret ไปค้างใน state
# stack ของ Phase 3 (sensorstream-bear-*) ทำมือด้วย Terraform ไฟล์นี้ห้าม backend แตะ

locals {
  account      = data.aws_caller_identity.current.account_id
  stack_fn     = "arn:aws:lambda:us-east-1:${local.account}:function:sensorstream-*"
  phase3_fn    = "arn:aws:lambda:us-east-1:${local.account}:function:${local.workflow_name}-*"
  stack_logs   = "arn:aws:logs:us-east-1:${local.account}:log-group:/aws/lambda/sensorstream-*"
  phase3_logs  = "arn:aws:logs:us-east-1:${local.account}:log-group:/aws/lambda/${local.workflow_name}-*"
  backend_s3   = ["stacks/*", "FaaSrLog/*", "control/stacks.json"]
  backend_list = ["stacks/*", "FaaSrLog/*", "control/*"]
}

resource "aws_iam_user" "backend" {
  name          = "sensorstream-backend"
  force_destroy = true # ลบ access key ที่สร้างนอก Terraform ไปด้วยตอน destroy
}

resource "aws_iam_user_policy" "backend" {
  name = "sensorstream-backend"
  user = aws_iam_user.backend.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "StackLambdas"
        Effect = "Allow"
        Action = [
          "lambda:CreateFunction", "lambda:GetFunction", "lambda:GetFunctionConfiguration",
          "lambda:UpdateFunctionCode", "lambda:UpdateFunctionConfiguration", "lambda:DeleteFunction",
          "lambda:PutFunctionEventInvokeConfig", "lambda:TagResource",
        ]
        Resource = local.stack_fn
      },
      {
        Sid      = "KeepPhase3Lambdas"
        Effect   = "Deny"
        Action   = "lambda:*"
        Resource = local.phase3_fn
      },
      {
        Sid       = "PassLambdaRole"
        Effect    = "Allow"
        Action    = "iam:PassRole"
        Resource  = aws_iam_role.lambda.arn
        Condition = { StringEquals = { "iam:PassedToService" = "lambda.amazonaws.com" } }
      },
      {
        # คนสร้าง Lambda จาก image ต้องดึง image จาก repo ได้
        Sid      = "LambdaImage"
        Effect   = "Allow"
        Action   = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:DescribeImages"]
        Resource = aws_ecr_repository.lambda.arn
      },
      {
        Sid      = "StackLogGroups"
        Effect   = "Allow"
        Action   = ["logs:CreateLogGroup", "logs:PutRetentionPolicy", "logs:DeleteLogGroup"]
        Resource = [local.stack_logs, "${local.stack_logs}:*"]
      },
      {
        Sid      = "KeepPhase3Logs"
        Effect   = "Deny"
        Action   = "logs:*"
        Resource = [local.phase3_logs, "${local.phase3_logs}:*"]
      },
      {
        Sid      = "StackObjects"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = [for p in local.backend_s3 : "${aws_s3_bucket.data.arn}/${p}"]
      },
      {
        Sid       = "ListStackPrefixes"
        Effect    = "Allow"
        Action    = "s3:ListBucket"
        Resource  = aws_s3_bucket.data.arn
        Condition = { StringLike = { "s3:prefix" = local.backend_list } }
      },
    ]
  })
}

output "backend_user" {
  value = aws_iam_user.backend.name
}
