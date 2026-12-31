# Rollback Guide

## 1. Branch & Code Rollback
All Controlled Production Readiness changes live on branch `feat/production-readiness` (branched from `main` at `8920a09`).
- **Return to stable baseline immediately:**
  ```bash
  git checkout main
  ```
- **Revert a specific commit if already merged:**
  ```bash
  git revert <commit-sha>
  ```

## 2. Vercel Deployment Rollback
- In Vercel Dashboard -> `arabianconcierge-v4` -> Deployments, select any previous `READY` deployment (e.g., commit `8920a09`) and click **Promote to Production**.

## 3. Data Safety
- All Blob stores (`admin_state_v1.json`, `instance_billing_v2.json`, `trial_links_v1.json`, `voice_calls_v2.json`) use additive fields only. Reverting code does not delete bookings, balances, or trial links.
- Setting `INSTANCE_MODE=broker` restores the storefront-first root `/` behavior instantly via environment variable without code changes.
