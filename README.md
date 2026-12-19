# FraudShield AI — Intelligent Financial Fraud Detection System

**FraudShield AI** is a serverless, explainable financial transaction monitoring and suspicious activity detection platform built for the **AWS Winter League 2026 Main Challenge**.

> **Scope & Safety Notice**: FraudShield AI is a decision-support monitoring platform using **synthetic / demo data only**. It is not a payment gateway, does not process real money or real customer/card data, and never claims real-time payment blocking. Risk scores represent the deterministic sum of configured risk points (`0–100`), not a probability of fraud.

## Key Capabilities Implemented
- **Deterministic 5-Factor Risk Engine (`backend/shared/riskEngine.js`)**: Weighted scoring across Unusual Amount (`25`), High Frequency (`20`), New Device (`20`), Unusual Location (`20`), and Failed Attempts (`15`) with `Low (0–29)`, `Medium (30–59)`, and `High (60–100)` classifications.
- **Serverless Lambda Backend (`backend/functions/`)**:
  - `analyzeTransaction` & `batchAnalyze` (single & CSV batch ingestion)
  - `getTransactions`, `getRiskSummary` (dashboard KPIs & chart series)
  - `getFraudAlerts`, `updateReviewStatus` (with immutable audit trail)
  - `getDevices` (Device Intelligence), `investigations` (Investigation Center CRUD)
  - `manageSettings` (Admin-only configurable weights & thresholds)
  - `generateExplanation` (Optional Level 2 Amazon Bedrock integration, disabled until enabled in AWS)
- **React + Vite Application (`frontend/`)**: Public Landing & Login pages, live Dashboard, Transaction Analysis (+ Batch CSV), Transactions history & detail drawer, Fraud Alerts queue, Device Intelligence, Location Intelligence, Investigation Center, Analytics, CSV/Print-PDF Reports, and Admin Settings.
- **AWS Infrastructure (`infrastructure/template.yaml`)**: AWS SAM template for Private S3 + CloudFront (OAC), Cognito User Pool & Groups, HTTP API JWT Authorizer, 5 DynamoDB tables, SNS Topic, and 10 least-privilege Lambdas.

## Project Structure
```text
FraudShield AI/
├── frontend/               # React + Vite SPA
├── backend/
│   ├── functions/          # One folder per AWS Lambda handler
│   ├── shared/             # riskEngine.js, validation.js, database.js, notifications.js, http.js
│   ├── tests/              # Node test runner suites (unit + handler tests)
│   └── localServer.js      # Local HTTP server routing to exact Lambda handlers
├── infrastructure/         # AWS SAM template.yaml + deploy.ps1
├── docs/                   # Architecture, testing report, demo guide, article
└── sample-data/            # Synthetic JSON & CSV datasets
```

## Quick Start (Local Development)

### 1. Run Backend Tests
```powershell
cd backend
npm install
npm test
```

### 2. Run Local API Server
```powershell
cd backend
npm run dev
```

### 3. Run Frontend
```powershell
cd frontend
npm install
npm run dev
```

### 4. Deploy to AWS
See [architecture.md](docs/architecture.md) and run `infrastructure/deploy.ps1` from a machine with AWS CLI and AWS SAM CLI configured.
