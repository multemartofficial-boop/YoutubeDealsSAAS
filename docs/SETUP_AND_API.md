# Kordia — Setup, Architecture, API & Deployment Guide

## 1. Architecture Overview
Kordia is a full-stack Creator Business Operating System built with:
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, jsPDF, Lucide Icons, Motion.
- **Backend**: Express (`server.ts`) with server-side authentication, workspace isolation, AI document processing, UddoktaPay checkout/verification, and Super Admin controls.
- **Database**:
  - **Production / Cloud**: Supabase PostgreSQL + Auth + Storage using `/supabase/migrations/001_initial_schema.sql` with workspace-scoped Row Level Security (RLS).
  - **Local / Preview Persistence**: Built-in relational SQLite database (`data/kordia.db`) via Node 22 `node:sqlite`, mirroring the Supabase relational schema so every workflow works out of the box even before external Supabase credentials are added.

## 2. Environment Variables (`.env`)
Copy `.env.example` and configure secrets in your hosting environment or AI Studio Secrets panel:
- `GEMINI_API_KEY`: Server-side Gemini API key (`@google/genai`, model `gemini-4-hydrogen`). Never exposed to the browser.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: Optional Supabase project credentials.
- `UDDOKTAPAY_API_KEY`, `UDDOKTAPAY_BASE_URL`, `UDDOKTAPAY_MODE`: UddoktaPay merchant credentials (`sandbox` or `production`).
- `ADMIN_PASSCODE`: Passcode for `/control-center` Super Admin authentication. If unset, the first visitor to `/control-center` can claim and set the admin passcode via the one-time bootstrap form.
- `SESSION_SECRET`: HMAC-SHA256 signing secret for bearer tokens (auto-generated in memory if omitted).

## 3. Supabase Setup
1. Create a Supabase project.
2. Open the SQL Editor and execute `/supabase/migrations/001_initial_schema.sql`.
3. Create a private storage bucket named `creator-documents` with RLS restricted to `is_workspace_member((storage.foldername(name))[1]::uuid)`.
4. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to server secrets.

## 4. UddoktaPay Bangladesh Payment Integration
- Checkout initiation: `POST /api/billing/checkout` calls UddoktaPay `POST {UDDOKTAPAY_BASE_URL}/checkout-v2` with `RT-UDDOKTAPAY-API-KEY`.
- Verification: `POST /api/billing/verify` calls UddoktaPay `POST {UDDOKTAPAY_BASE_URL}/verify-payment` using `invoice_id` and activates subscriptions **only** after server-side confirmation (`status === "COMPLETED"`).
- Webhook handler: `POST /api/webhooks/uddoktapay` verifies the `RT-UDDOKTAPAY-API-KEY` header and enforces idempotent processing on `reference_id`.
- When `UDDOKTAPAY_API_KEY` is not yet configured, Kordia clearly labels billing checkout as **Sandbox Preview Mode** so developers can test the full pending → verify → active lifecycle honestly without pretending a live gateway transfer occurred.

## 5. Core API Endpoints
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/onboarding`
- `GET/POST/PATCH/DELETE /api/brands`, `/api/deals`, `/api/contracts`, `/api/deliverables`, `/api/revisions`, `/api/invoices`, `/api/payments`, `/api/expenses`, `/api/rate-cards`, `/api/compliance`, `/api/usage-rights`, `/api/automations`, `/api/documents`, `/api/tickets`
- `POST /api/ai/extract-deal`, `POST /api/ai/extract-contract`, `POST /api/ai/compliance-check`
- `GET /api/search?q=...` (Global categorized search)
- `GET/POST/PATCH /api/admin/*` (Protected by `requireAdmin` bearer verification)

## 6. Deployment
```bash
npm install
npm run build
npm start
```
