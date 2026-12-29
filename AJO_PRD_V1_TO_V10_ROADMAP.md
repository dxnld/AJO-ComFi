# AJO ComFi — Renewed Product Requirements Document (v1.0 → v10.0)

**Product Name:** AJO ComFi — Community Finance Platform  
**Source Baseline:** Original Ajo PRD v2.0 (`Ajo_PRD_v1_him_ae586102.pdf`)  
**Primary Market:** Nigeria (pan-African expansion in later versions)  
**Document Status:** Renewed Master Roadmap (v1.0 Launch Baseline + v1.5–v10.0 Deferred Features)

---

## v1.0 — Core Launch Baseline (Matches Original PRD Design)

**Goal:** Deliver a trustworthy, clean, mobile-first digital Ajo/Esusu platform with automated ledgers, transparent Ajo Score, and peer-to-peer lending unlocked at Gold (600+).

### Included & Live in v1.0
- **Accounts & Security:** Phone/email sign-up with Step 1 duplicate checks, OTP verification, 6-digit login PIN, 4-digit transaction PIN, optional **Fingerprint / Face ID** biometric payment verification (`WebAuthn`), unique usernames, profile editing.
- **KYC Tiers:** Tier 0 (view-only), Tier 1 (basic BVN/NIN), Tier 2 (full KYC) with clear upgrade path.
- **Digital Wallet & MiniPay Deposit Rails (v1.0-beta Primary):** Real-time available/pending/escrow balance, instant zero-fee wallet-to-wallet transfers, clean transaction history & receipts, **1-tap MiniPay browser deposit** (`window.ethereum.isMiniPay` → Celo `USDC`/`USDT`/`cUSD`/`cNGN` with auto-scanning), and **server-side Nigerian Bank Transfer → Celo stablecoin on-ramp adapter** (**Partna** dynamic bank accounts & **Fonbnk** Instant Pay — activates live once `PARTNA_API_KEY` or `FONBNK_CLIENT_ID` + `FONBNK_SIGNATURE_SECRET` are set in server secrets). Paystack NGN checkout remains available as secondary/future rail.
- **Communities (Ajo Circles):** Create & join public/private groups, weekly/biweekly/monthly cadence, random or admin-assigned payout order, 1–7 day grace period, live contribution ledger, owner reminder button (with cooldown), archive history.
- **P2P Lending Marketplace:** Loan requests & offers, **600+ (Gold) score gate**, escrow locking, automated repayment deduction on cycle payout, late/default penalties.
- **Ajo Score Engine (`0–1,000`, starts at `500`):**
  - **Admin-locked updates** (cannot be self-farmed via API).
  - **PRD Section 11.3 Score Tiers (Live):**
    - **Platinum (`800–1,000`)** — *Highly Trusted* · Highest loan limits, featured in feed, priority support
    - **Gold (`600–799`)** — *Reliable* · High loan limits, P2P Loans unlocked, score-gated communities
    - **Silver (`400–599`)** — *Building Trust* · Standard limits, progress toward Gold
    - **Bronze (`200–399`)** — *Needs Improvement* · Reduced loan eligibility, early withdrawal disabled
    - **At Risk (`0–199`)** — *High Risk* · Limited features, cannot borrow, restricted access
  - **Active Point Weights** (reduced positive weights for sustainable progression):  
    `+15` Cycle completed · `+10` Early contribution · `+8` Early loan repayment · `+6` Challenge · `+5` On-time loan repayment · `+3` On-time contribution  
    Penalties: `-10` Late (grace) · `-25` Late (after grace) · `-40` Loan 7+ days overdue · `-50` Missed contribution · `-75` Cycle disruption · `-100` Loan default
    *(Original PRD defaults for reference: `+50 / +15 / +30 / +20 / +20 / +10`.)*
- **Notifications & Onboarding:** First-time-only onboarding carousel, live notification bubbles, tap-to-mark-read alert feed, customer support flow.

### Remaining v1.0 Sign-Off Items (Before Public Launch)
- [ ] Add live `PARTNA_API_KEY` (and/or `FONBNK_CLIENT_ID` + `FONBNK_SIGNATURE_SECRET`) to activate automatic NGN bank-transfer → Celo stablecoin orders
- [ ] Confirm licensed payment processor / microfinance bank custody agreement (CBN compliance)
- [ ] Finalize live Paystack webhook secret, production DB backups (7-year retention target), and SMS OTP provider
- [ ] Complete security review of rate limits, CSRF/CORS origins, and audit logs
- [ ] Legal sign-off on Terms, Privacy Policy, interest rate cap (recommended ≤15%/month), and dispute SLA

---

## Explicitly Not Relevant for v1.0 (Deferred Out of Scope)

The following items are **kept out of the v1.0 core launch scope** (per original PRD Page 18 and product focus):
- Investment products / **AJO Asset Vault** (deferred to **v4.0**)
- Additional multi-region FX corridors beyond MiniPay/Celo stablecoin rails (deferred to **v5.0**)
- Automated Bee Agents & paper trading (deferred to **v7.0**)
- External EV/vehicle partner integrations or third-party terminals (deferred to **v8.0** — nothing built inside the app)
- Corporate/business accounts & featured paid loan listings (deferred to **v9.0**)
- Bidding-based payout order (deferred to **v2.0**)
- Downloadable PDF statements (deferred to **v1.5**)

---

## v1.5 — Launch Hardening & Operational Polish
**Purpose:** Close remaining P1 operational gaps from the original PRD once v1.0 users are onboarded.
- [ ] Unique **virtual bank accounts (NUBAN)** per user via Paystack/Flutterwave
- [ ] **Early Partial Payout Withdrawal** engine with sliding-scale fee (`1.5%` ≤7d, `3%` 8–30d, `4%` 31–60d, `5%` >60d) and clear fee confirmation
- [ ] **Pre-cycle 48h low-balance alerts** & automated contribution auto-debit queue (Bull/Redis)
- [ ] **2-hour anti-fraud hold** on bank withdrawals `> ₦50,000` with mandatory biometric re-auth
- [ ] **Minimum balance floor** when an active loan is outstanding
- [ ] **SMS fallback reminders** (7d / 3d / 1d / day-of) + **Smile Identity / Dojah** live BVN/NIN & liveness KYC
- [ ] **Downloadable PDF wallet statements** (Tier 2 users)
- [ ] **In-app Dispute Ticket System** with 48-hour SLA tracking

---

## v2.0 — Social Layer, Challenges & Gamified Retention
**Purpose:** Drive Month-3 retention (`> 60%` target) through positive community habits.
- [ ] **Platform Challenges** (3-month streak, 6-month on-time repayment, Zero-Default, Top Lender, First Payout)
- [ ] **Friend Challenges** (private group leaderboards among followed users)
- [ ] **Contribution & Repayment Streaks** with 3/6/12-cycle milestones
- [ ] **Permanent Achievement Badges** + shareable branded cards (WhatsApp, X, Instagram)
- [ ] **One-directional Follow Graph** & personalized Activity Feed (public milestones only — never private balances)
- [ ] **Bidding-based payout order** inside communities
- [ ] **30/90/365-day historical Ajo Score trend graph**

---

## v3.0 — Advanced Trust, Tiered Access & Portable Credit
**Purpose:** Turn proven Ajo behaviour into portable reputation outside the app.
- [ ] **HMAC-SHA256 Signed Portable Ajo Score Proof** (Copy/Export JSON with verification code, on-time %, KYC tier, completed cycles, defaults)
- [ ] **Optional Platform-Wide Circle Tier Gates** (Starter `≤₦50k`, Growth `≤₦200k`, High-Value `>₦200k`)
- [ ] **Reserve-Backed Hybrid Circles** (penalty-funded community buffer + upfront written exit/partial-refund rules)
- [ ] **External Credit Bureau / Lender Verification API** (opt-in, NDPA-compliant consent)

---

## v4.0 — AJO Asset Vault (Personal Wealth & RWA)
**Purpose:** Extend Wallet with separated personal investment capital after licensing & legal review.
- [ ] Personal Asset Vault (`AV-XXXXXX`) placed strictly inside **Wallet** (never Home)
- [ ] Wallet-to-vault deposits (`NGN` / `USDC`) with PIN/biometric auth — **inactive by default**
- [ ] Pending on-chain deposit hash registration (`USDC`, `cNGN`, `USDT`) awaiting confirmation
- [ ] Inactive-only withdrawals back to regular AJO wallet
- [ ] Explicit **Activation & Deactivation Requests** with mandatory risk/terms acceptance
- [ ] **Management Approval Dashboard** (Approve / Request Info / Reject, vault search, KPIs)
- [ ] **Maker-Checker Dual Control** for allocations `≥ ₦250,000`
- [ ] **Strict Principal vs Profit Separation** (only verified, realised net profit flows to ordinary wallet; idempotent payouts; transparent loss impairment)
- [ ] Modular **Web3 & Traditional/RWA Strategy Adapters** (audited contracts + SEC Nigeria licensed partners only)
- [ ] Immutable **SHA-256 hash-chained audit trail**

---

## v5.0 — Multi-Currency & Cross-Border Stablecoin Rails
**Purpose:** Support diaspora savings circles and low-fee digital dollar reserves cleanly.
- [ ] Formalize **Celo / USDC / cNGN / USDT** wallet rails with live FX & confirmation webhooks
- [ ] Cross-border contribution circles for Nigerian diaspora communities
- [ ] Automated blockchain indexer & treasury reconciliation

---

## v6.0 — Live Community Tools & Localization
**Purpose:** Make Ajo accessible to every community across Nigeria.
- [ ] Hardened in-circle audio/video rooms for group meetings & trust building
- [ ] **Web Admin Dashboard** for community organisers managing large groups
- [ ] **Multi-language UI** (English, Yoruba, Igbo, Hausa, Pidgin)
- [ ] WCAG 2.1 AA accessibility & offline-first balance/history sync

---

## v7.0 — Autonomous Account Agents (Bee Agents)
**Purpose:** Optional programmable automation for power users after core trust is proven.
- [ ] Rule-bound savings/lending agents with strict daily & per-tx safety caps
- [ ] Isolated `agentScore` (never inflates human `ajoScore`; blocks same-owner farming)
- [ ] Global kill switch (`AGENTS_ENABLED`) & sandbox-first simulation mode

---

## v8.0 — Ecosystem & Real-World Asset Partner Pilots
**Purpose:** Enable real-world productive-asset ownership circles strictly through vetted external partners.
- [ ] **Joint Pre-Launch Checklist (Outside App First):**
  - Written default, repossession, ownership, and resale agreement
  - End-to-end member journey mapped across both organizations
  - NDPA-compliant data-sharing MOU (identity + payment behaviour ↔ verified delivery/usage)
  - Small documented pilot in 1–2 cities (track completion, default, and satisfaction data)
  - Joint outreach to NADDC, CBN sandbox, and state EV/CNG incentive programmes
  - Joint community onboarding & WhatsApp/in-person education
- [ ] **External Partner Responsibilities (Built by Partner, Not Inside AJO ComFi):**
  - Ajo-friendly 6–18 month packages, payout-aligned plans, dedicated after-sales/spares/charging, bundled TCO, real production & delivery timelines

---

## v9.0 — Institutional, Corporate & Cooperative Suite
**Purpose:** Monetize large managed organizations and high-volume lenders.
- [ ] Corporate/association & payroll-deducted managed circles
- [ ] **Premium Membership** (`₦500–₦1,500/month` indicative: analytics, higher limits, priority support)
- [ ] Featured / promoted lender offers in marketplace
- [ ] Partner APIs for cooperatives and microfinance banks

---

## v10.0 — Pan-African Community Finance Infrastructure
**Purpose:** Scale proven Nigerian ROSCA + credit infrastructure across West & East Africa.
- [ ] Multi-country regulatory licensing & regional settlement corridors
- [ ] Interoperable open trust-score network across participating institutions
- [ ] Regulator-grade automated compliance reporting & 7-year immutable ledger archival

---

## Open Decisions Required Before Public Launch (from PRD Section 19)
1. **Regulatory License Path:** PSSP, Microfinance Bank (MFB), or partnership with a licensed CBN institution?
2. **Interest Rate Cap:** Confirm maximum P2P loan interest rate (PRD recommends `15%/month` cap).
3. **Early Withdrawal Fee Schedule:** Finance/ops sign-off on the `1.5%–5%` sliding scale.
4. **Dispute Resolution SLA:** Confirm escalation path for disputed auto-debits.
5. **Community Reserve Funding:** Penalty fees only, or platform-seeded float?
6. **Launch Languages:** English-only for v1.0, or add Yoruba/Igbo/Hausa?
7. **Biometric KYC Gate:** Require selfie + liveness at Tier 1 or strictly Tier 2?
8. **Pre-Session Extra Modules:** Decide whether to keep **Celo/USDC**, **Bee Agents**, and **Video Calls** visible or feature-flagged off during v1.0 launch.
