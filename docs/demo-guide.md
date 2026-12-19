# FraudShield AI — Judge Demonstration Guide

## Pre-Demo Checklist
1. Start the local API server (`cd backend; npm run dev`) or point `frontend/.env` to your deployed API Gateway + Cognito outputs.
2. Start the frontend (`cd frontend; npm run dev`) and open `http://localhost:5173`.

## Walkthrough Sequence
1. **Landing Page (`/`)**: Highlight the synthetic-data scope, deterministic 0–100 scoring philosophy, and serverless AWS architecture.
2. **Login (`/login`)**: Sign in as **Fraud Analyst** (or **Administrator** to demonstrate RBAC on Settings).
3. **Dashboard (`/dashboard`)**: Show the 4 live KPI cards (`Total Transactions`, `Suspicious Transactions`, `High-Risk (Score ≥ 60)`, `Pending Investigations`), volume trend line chart, risk distribution doughnut chart, recent suspicious transactions, and recent alerts.
4. **Normal Transaction (`/analyze`)**: Click **Preset: Normal (Low)** and submit → evaluates to `0/100 (Low Risk)` with all 5 rule checks passing.
5. **High-Risk Transaction (`/analyze`)**: Click **Preset: All 5 Factors (100)** and submit → evaluates to `100/100 (High Risk)`, displays all 5 triggered factor weights (`+25`, `+20`, `+20`, `+20`, `+15`), and automatically generates an alert (`ALT-TXN-...`).
6. **Batch CSV Analysis (`/analyze`)**: Click **Load Sample CSV** and run batch evaluation to show multi-row ingestion and duplicate/invalid row handling.
7. **Fraud Alerts (`/alerts`) & Investigation Center (`/investigations`)**: Update an alert status, open/escalate an investigation case, add analyst notes, and show the timestamped `auditTrail`.
8. **Device & Location Intelligence (`/devices`, `/locations`), Analytics (`/analytics`), Reports (`/reports`)**: Export CSV or print-to-PDF report.
9. **Admin RBAC (`/settings`)**: Sign in as **Administrator** to adjust rule weights/thresholds and show immediate effect on new evaluations (and `403 Forbidden` if attempted by a Fraud Analyst).
