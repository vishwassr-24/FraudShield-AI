# FraudShield AI - AWS SAM + S3/CloudFront Deployment Script (PowerShell)
param(
  [string]$StackName = "fraudshield-ai",
  [string]$Region = "us-east-1",
  [string]$BedrockEnabled = "false"
)

$ErrorActionPreference = "Stop"

Write-Host "1. Installing backend production dependencies..."
Push-Location ..\backend
npm ci --omit=dev
Pop-Location

Write-Host "2. Building and deploying AWS SAM stack..."
sam build --template-file template.yaml
sam deploy `
  --stack-name $StackName `
  --region $Region `
  --capabilities CAPABILITY_IAM `
  --resolve-s3 `
  --parameter-overrides BedrockEnabled=$BedrockEnabled

$outputs = aws cloudformation describe-stacks `
  --stack-name $StackName `
  --region $Region `
  --query "Stacks[0].Outputs" | ConvertFrom-Json

$apiUrl = ($outputs | Where-Object OutputKey -eq "ApiEndpoint").OutputValue
$bucket = ($outputs | Where-Object OutputKey -eq "FrontendBucketName").OutputValue
$cfUrl = ($outputs | Where-Object OutputKey -eq "CloudFrontUrl").OutputValue
$clientId = ($outputs | Where-Object OutputKey -eq "UserPoolClientId").OutputValue

Write-Host "3. Building frontend with deployed API & Cognito outputs..."
Push-Location ..\frontend
$env:VITE_API_BASE_URL = $apiUrl
$env:VITE_AUTH_MODE = "cognito"
$env:VITE_AWS_REGION = $Region
$env:VITE_COGNITO_CLIENT_ID = $clientId
npm ci
npm run build

Write-Host "4. Syncing frontend dist/ to private S3 bucket ($bucket)..."
aws s3 sync dist/ "s3://$bucket/" --delete
Pop-Location

Write-Host "Deployment complete!"
Write-Host "CloudFront URL: $cfUrl"
Write-Host "API Endpoint:   $apiUrl"
