# FraudShield AI — Serverless AWS Architecture

## High-Level Architecture Diagram

```mermaid
flowchart LR
  User["Analyst / Admin Browser"] -->|"HTTPS"| CF["Amazon CloudFront"]
  CF -->|"OAC (SigV4)"| S3["Private Amazon S3 Bucket<br/>(React + Vite SPA)"]
  User -->|"Sign-In (JWT)"| Cognito["Amazon Cognito<br/>User Pool + RBAC Groups"]
  User -->|"API Requests + Bearer JWT"| APIGW["API Gateway HTTP API<br/>(Cognito JWT Authorizer)"]

  APIGW --> L1["analyzeTransaction"]
  APIGW --> L2["batchAnalyze"]
  APIGW --> L3["getTransactions / getRiskSummary"]
  APIGW --> L4["getFraudAlerts / updateReviewStatus"]
  APIGW --> L5["getDevices / investigations"]
  APIGW --> L6["manageSettings (Admin only)"]
  APIGW --> L7["generateExplanation (Optional)"]

  L1 & L2 & L3 & L4 & L5 & L6 --> DDB[("Amazon DynamoDB<br/>Transactions, Devices, Alerts,<br/>Investigations, Config")]
  L1 & L2 -->|"High Risk >= 60 (Non-fatal)"| SNS["Amazon SNS Topic"]
  L7 -.->|"Level 2 (BEDROCK_ENABLED=true)"| Bedrock["Amazon Bedrock"]
  L1 & L2 & L3 & L4 & L5 & L6 & L7 --> CW["Amazon CloudWatch Logs"]
```

## Core Design Decisions

1. **Deterministic Backend Risk Engine (`backend/shared/riskEngine.js`)**
   - The risk score (`0–100`) is the deterministic sum of five weighted factors (`25 + 20 + 20 + 20 + 15 = 100`), never a fraud probability.
   - Pure function decoupled from AWS SDK calls, guaranteeing identical outputs for identical inputs + rules configuration.
2. **DynamoDB Access Pattern Modeling**
   - `FraudShieldTransactions`: PK `transactionId`, GSIs `CustomerCreatedAtIndex` (`customerId`, `createdAt`) and `RiskLevelCreatedAtIndex` (`riskLevel`, `createdAt`), plus conditional `attribute_not_exists(transactionId)` to prevent duplicate ingestion.
   - `FraudShieldDevices`: Composite PK `deviceId` + SK `customerId`.
   - `FraudShieldAlerts`: PK `alertId`, GSI `StatusCreatedAtIndex` (`status`, `createdAt`).
   - `FraudShieldInvestigations`: PK `investigationId` with notes and immutable `auditTrail` arrays.
   - `FraudShieldConfig`: PK `configKey` (`RISK_RULES`) for Administrator-managed thresholds.
3. **Security & Role-Based Access Control (RBAC)**
   - **Frontend**: Private S3 bucket with public access completely blocked, served exclusively through CloudFront Origin Access Control (OAC).
   - **Authentication & Authorization**: API Gateway HTTP API validates Cognito JWTs; Lambda handlers enforce group membership (`Administrator` vs `FraudAnalyst`) in `backend/shared/http.js`. Only `Administrator` can `PUT /settings/rules`.
   - **Data Hygiene**: `backend/shared/validation.js` explicitly rejects sensitive real-world PCI/PII keys (`cardNumber`, `cvv`, `pin`, `password`, `ssn`, `pan`).
   - **Fault Isolation**: SNS failures in `backend/shared/notifications.js` are caught and returned as metadata so alerting never blocks transaction evaluation or persistence.
