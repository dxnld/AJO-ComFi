# AJO ComFi — Post-PRD Roadmap & To-Do List

The running app stays aligned with the **original Ajo PRD v2.0** (`Ajo_PRD_v1_him_ae586102.pdf`).  
Everything built beyond the original v1.0/v2.0 PRD scope has been moved here as a structured To-Do backlog so the core product stays focused and clean.

---

## Live Now (Matches Original Ajo PRD v2.0)
- [x] Phone/Email Sign-Up, OTP, 6-digit PIN, Optional Biometric Lock (Face ID / Fingerprint for payments)
- [x] KYC Tiers 0 / 1 / 2 & unique usernames (with Step 1 duplicate checks)
- [x] Digital NGN Wallet (Paystack deposit, bank withdrawal, wallet-to-wallet transfer, transaction history)
- [x] Communities / Savings Circles (Public/Private, Weekly/Biweekly/Monthly, Random/Admin-assigned, 1–7 grace days, reminders, payout automation, ledger)
- [x] P2P Lending Marketplace (600+ / Gold+ unlock, escrow, auto-repayment on payout, default penalties)
- [x] Ajo Score Engine (0–1,000, starting at 500, **PRD Section 11.3 tiers**: Platinum `800–1,000`, Gold `600–799`, Silver `400–599`, Bronze `200–399`, At Risk `0–199`; admin-locked manual endpoint to prevent self-farming)
- [x] Notifications, reminders & first-time-only onboarding

> **Note on Score Event Weights:**  
> Live app currently keeps the reduced positive weights (`+15` cycle complete, `+10` early contribution, `+8` early loan repay, `+6` challenge, `+5` on-time loan repay, `+3` on-time contribution) requested earlier, while penalties match PRD Section 11.2 (`-10 / -25 / -40 / -50 / -75 / -100`). Restore to PRD defaults (`+50 / +15 / +30 / +20 / +20 / +10`) whenever desired.

---

## To-Do — Deferred Beyond Original PRD v1.0

### 1. AJO Asset Vault (PRD Page 18: "Investment products — Out of Scope for Version 1.0")
- [ ] Personal Asset Vault (`AV-XXXXXX`) inside Wallet tab (separate from Home)
- [ ] Wallet-to-vault deposits (`NGN` / `USDC`) with `PinGuard`/biometric auth — inactive by default
- [ ] On-chain deposit hash registration (`USDC`, `cNGN`, `USDT`) held as `PENDING` until confirmed
- [ ] Inactive-only vault withdrawals back to regular AJO wallet
- [ ] Explicit activation & deactivation requests with mandatory risk/terms disclosure
- [ ] Management Approval Dashboard (KPIs, Approve / Request Info / Reject, vault search)
- [ ] Maker-checker dual control for requests ≥ `₦250,000`
- [ ] Profit separation ledger (principal separate from realised distributable net profit, idempotent payout to wallet)
- [ ] Modular Web3 & Traditional/RWA strategy adapters (sandbox-first; live only after audits & licensing)
- [ ] Immutable SHA-256 hash-chained audit trail
- [ ] SEC Nigeria / legal compliance review, licensed MFB/processor custody, and blockchain confirmation indexer

### 2. Advanced Trust & Credit Portability (Post-PRD)
- [ ] HMAC-SHA256 signed portable Ajo Score proof export (Copy / Download JSON for external lenders)
- [ ] Platform-wide tiered circle join locks (Starter `≤₦50k`, Growth `≤₦200k`, High-Value `>₦200k`)
- [ ] Reserve-backed hybrid circle mode & upfront written-agreement workflow
- [ ] Dedicated Circles Guide modal covering tiers, default rules, and custody model

### 3. Existing Pre-Session Modules Outside PRD v1.0 (Decide Keep vs Defer)
- [ ] Review **Celo / USDC** multi-currency features (PRD Page 18 lists foreign currency wallets as out of scope for v1.0)
- [ ] Review **Bee Agents** automated agent lending & paper-trading sandbox
- [ ] Review **Video Calls** inside circles

### 4. Remaining Original PRD Items to Build / Verify (v1.0 → v1.5)
- [ ] Virtual bank account auto-provisioning (unique NUBAN per user via Paystack/Flutterwave)
- [ ] Early partial payout withdrawal sliding-scale fee engine (PRD Section 9: `1.5%–5%` fee)
- [ ] Downloadable PDF bank/wallet statement for Tier 2 users (v1.5)
- [ ] Challenges, streaks & permanent achievement badges (PRD Section 12)
- [ ] Social follow graph & activity feed (PRD Section 13)
- [ ] 2-hour anti-fraud hold on bank withdrawals `>₦50,000` (PRD Section 14.3)
- [ ] SMS fallback reminders (7d / 3d / 1d / day-of) & Smile Identity / Dojah live KYC

### 5. Joint Partnership To-Do (Kept Strictly Outside the App)
- [ ] Partner with a CBN-licensed payment processor or microfinance bank for regulated custody
- [ ] Agree in writing on default, ownership, recovery, and resale rules before any asset-linked pilot
- [ ] Design joint end-to-end member journey & NDPA-compliant data-sharing MOU
- [ ] Run a small documented pilot in 1–2 cities and collect completion/default data
- [ ] Approach NADDC, CBN sandbox, and state EV/CNG programmes with pilot evidence
- [ ] External partner deliverables (AMW only — nothing built in AJO ComFi): 6–18 month packages, payout alignment, after-sales/spares/charging, bundled TCO, real delivery timelines
