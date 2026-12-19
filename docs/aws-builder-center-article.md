# Building FraudShield AI: An Explainable Serverless Financial Transaction Monitoring System on AWS

*Submission for AWS Winter League 2026*

## Why Explainability Comes First in FinTech Monitoring
Financial institutions process massive volumes of transactions where manual review of every event is impossible. Yet jumping straight to opaque black-box ML models creates auditability and compliance headaches: analysts need to know **why** a transaction was flagged.

**FraudShield AI** solves this with a transparent, serverless decision-support architecture built strictly on synthetic demo data. Rather than predicting a fraud probability or claiming real-time payment blocking, FraudShield AI computes a deterministic **0–100 risk score** from five configurable rules:
- **Unusual Amount** (+25 pts): Amount exceeds a configurable multiplier of the customer baseline.
- **High Frequency** (+20 pts): Recent transaction velocity meets or exceeds the window threshold.
- **New Device** (+20 pts): Device ID is flagged as new or absent from the customer's device registry.
- **Unusual Location** (+20 pts): Location deviates from prior customer geography or is marked unusual.
- **Failed Attempts** (+15 pts): Recent failed attempts meet or exceed the configured threshold.

## Serverless AWS Architecture
- **Frontend**: React + Vite hosted in a private Amazon S3 bucket behind CloudFront with Origin Access Control (OAC).
- **Auth & RBAC**: Amazon Cognito User Pool with `Administrator` and `FraudAnalyst` groups, enforced at API Gateway (JWT Authorizer) and inside Lambda handlers.
- **Compute**: Node.js 20 AWS Lambda functions sharing a zero-SDK-dependency `riskEngine.js` module.
- **Storage**: Five Amazon DynamoDB tables (`FraudShieldTransactions`, `FraudShieldDevices`, `FraudShieldAlerts`, `FraudShieldInvestigations`, `FraudShieldConfig`) with GSIs and conditional writes (`attribute_not_exists`) to prevent duplicate transaction ingestion.
- **Alerting & Optional AI**: Amazon SNS for High-risk notifications (fault-isolated so notification errors never fail transaction analysis) and an optional Amazon Bedrock handler (`generateExplanation`) gated by `BEDROCK_ENABLED=true`.

## What Was Tested and Verified Locally
- All 17 automated Node.js unit and handler tests pass locally against the shared `riskEngine.js`, `validation.js`, and local storage adapter (`USE_LOCAL_DB=true`), covering score boundaries, determinism, auth rejection (`401`/`403`), duplicate transaction conflict (`409`), batch CSV processing, investigation audit trails, and non-fatal SNS failure behavior.
- The React + Vite production bundle compiles cleanly (`npm run build`), and the AWS SAM template (`infrastructure/template.yaml`) is ready for deployment to an AWS account via `infrastructure/deploy.ps1`.
*(Note: Live AWS cloud deployment and live Amazon Bedrock inference require running `sam deploy` in a target AWS account with Bedrock model access enabled.)*
