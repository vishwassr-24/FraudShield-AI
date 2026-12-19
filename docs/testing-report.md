# FraudShield AI — Testing & Verification Report

## Automated Backend Suite (`node --test tests/*.test.js`)

Run command: `Set-Location backend; npm test`  
Result: **17 passed, 0 failed, 0 skipped** (`duration_ms: 626.6805`)

| Test Case | Suite | Observed Result |
| :--- | :--- | :--- |
| Normal transaction evaluates to 0 points / Low risk | `riskEngine.test.js` | Passed |
| Unusual amount adds exactly 25 points | `riskEngine.test.js` | Passed |
| High frequency adds exactly 20 points | `riskEngine.test.js` | Passed |
| New device adds exactly 20 points (status or registry mismatch) | `riskEngine.test.js` | Passed |
| Unusual location adds exactly 20 points (status or `previousLocation` change) | `riskEngine.test.js` | Passed |
| Failed attempts adds exactly 15 points | `riskEngine.test.js` | Passed |
| All five factors triggered yields 100 points and High risk alert | `riskEngine.test.js` | Passed |
| Classification boundaries (`0–29` Low, `30–59` Medium, `60–100` High) | `riskEngine.test.js` | Passed |
| Risk engine determinism for identical inputs | `riskEngine.test.js` | Passed |
| Validation rejects negative amounts, missing IDs, and sensitive PCI/PII keys | `riskEngine.test.js` | Passed |
| Unauthenticated requests rejected (`401`) | `handlers.test.js` | Passed |
| Invalid input payload rejected (`400`) | `handlers.test.js` | Passed |
| High-risk persistence, alert creation, duplicate ID rejection (`409`), status update, non-fatal SNS failure | `handlers.test.js` | Passed |
| RBAC rejects Fraud Analyst on `PUT /settings/rules` (`403`) and allows Administrator (`200`), updating live scoring | `v2.test.js` | Passed |
| Batch CSV analysis processes valid, invalid, and duplicate rows gracefully + device aggregation | `v2.test.js` | Passed |
| Investigations CRUD (open case, assign analyst, append notes, audit trail) | `v2.test.js` | Passed |
| Bedrock explanation returns `503` when disabled and builds deterministic prompt | `v2.test.js` | Passed |

## Local Server & Frontend Build Verification

- **Local API Smoke Test** (`node localServer.js` + HTTP requests):
  - `GET /health` → `ok`
  - `GET /dashboard` → `6` seeded transactions
  - `GET /devices` → `5` aggregated devices
  - `GET /investigations` → `2` seeded investigations
  - `GET /settings/rules` → `v1.0`
- **Frontend Production Build** (`npm run build` in `frontend/`):
  - `vite v6.4.6` transformed `2023` modules and built `dist/index.html`, `dist/assets/index-CVGQIQBZ.css`, and `dist/assets/index-gL7r0ToW.js` in `9.83s`.

## Pending Live AWS Cloud Verification
Live AWS infrastructure deployment (`sam deploy`), Amazon Cognito live sign-in, live Amazon DynamoDB table writes, live Amazon SNS delivery, and live Amazon Bedrock `ConverseCommand` execution have **not** been run in this local environment because AWS CLI and AWS SAM CLI are not installed on this machine. Run `infrastructure/deploy.ps1` from an environment with configured AWS & SAM CLIs to execute cloud verification.
