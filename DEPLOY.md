# Deploying MockDuo on AWS Amplify Hosting

This guide walks you step by step through deploying **MockDuo** (from the `web/` subfolder) on **AWS Amplify Hosting**, keeping secrets safe, avoiding surprise AWS bills, and updating Supabase and Google Login for your live URL.

---

## Before You Start: Verified Compatibility Check

- **Next.js version:** `16.5.3` (in `web/package.json`), which meets AWS Amplify's **Next.js 16.2+** requirement for native `src/proxy.ts` support on SSR compute.
- **Monorepo / subfolder layout:** Because your Next.js app lives inside `MockDuo/web/` instead of the repository root, Amplify needs `appRoot: web` inside `amplify.yml` and `AMPLIFY_MONOREPO_APP_ROOT=web` in Console environment variables (with `baseDirectory: .next` relative to `appRoot: web`).

---

## Step 1: Create an AWS Account & Set a Billing Budget Alert

1. Go to [aws.amazon.com](https://aws.amazon.com) and click **Create an AWS Account** (you will need a debit/credit card for identity verification, even when staying in the free tier).
2. Right after logging in, search **Billing and Cost Management** in the top AWS search bar.
3. In the left sidebar, click **Budgets → Create budget**.
4. Choose **Use a template (simplified) → Zero spend budget** (notifies you as soon as any charge > \$0.01 occurs) **or Monthly cost budget** set to **\$5.00** per month.
5. Enter your email address under notification recipients and click **Create budget**.
6. *(Recommended when creating the Amplify app below)* Pick the **Amplify Basic Plan (\$0/month)** where resources pause cleanly at free limits instead of billing overages.

---

## Step 2: Keep Secrets Safe — Compare Your Options

When Next.js runs server-side routes (`/api/*`) on AWS Amplify SSR compute, plain console environment variables are **not** automatically readable at server runtime unless written into `.env.production` during build or read via an AWS secrets service.

| Method | Cost | Security Level | Notes |
| :--- | :--- | :--- | :--- |
| **AWS Systems Manager (SSM) Parameter Store (Standard Tier)** *(Recommended)* | **\$0 / month** storage & standard calls | **High** (encrypted via KMS `SecureString`, branch-scoped under `/amplify/<app-id>/<branch>/...`) | Amplify Console **Secrets** stores secrets here automatically. Zero extra monthly cost. |
| **AWS Secrets Manager** | **\$0.40 / secret / month** + \$0.05 / 10k API calls (~ \$2/mo for 5 keys) | **Highest** (supports automatic credential rotation & cross-region sync) | Designed for enterprise DB rotation; unnecessary monthly fee for a student launch. |
| **Build-time `.env.production` (plain Console Env Vars only)** | **\$0** | **Medium / Lower** | Variables must be written into `.env.production` during `build`, placing values inside `.next` build artifacts and plain Console settings. |

### Recommended Approach for MockDuo
1. Put **non-secret settings** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `OPENAI_MODEL`, `LIVEKIT_URL`, `AMPLIFY_MONOREPO_APP_ROOT=web`) in **Amplify → App settings → Environment variables**.
2. Put **secret server keys** (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `LIVEKIT_API_SECRET`, `DEEPGRAM_API_KEY`, `JUDGE0_API_KEY`) in **Amplify → App settings → Secrets** (backed by free **AWS SSM Parameter Store Standard**).
3. In `amplify.yml`, turn off shell echoing (`set +x`) when writing runtime variables into `web/.env.production` so secrets never show up in CloudWatch/Amplify build logs.

---

## Step 3: Verify Secrets & `reference/` Stay Out of GitHub, Then Push to a Private Repo

Before pushing anything, double-check that local `.env*` files and the third-party `reference/` folder are ignored by Git.

1. Open a terminal in `C:\PROGRAMMING\PROJECTS\MockDuo` and run:
   ```powershell
   git status
   git check-ignore -v reference/ web/.env.local
   ```
   Confirm `reference/` and `web/.env.local` show as matched by `.gitignore` and do **not** appear in `git status`.
2. An `amplify.yml` file already exists in the **repository root** (`C:\PROGRAMMING\PROJECTS\MockDuo\amplify.yml`):
   ```yaml
   version: 1
   applications:
     - appRoot: web
       frontend:
         phases:
           preBuild:
             commands:
               - command -v nvm >/dev/null 2>&1 && (nvm use 22 || nvm install 22) || true
               - node -v
               - npm ci
           build:
             commands:
               - set +x
               - |
                 node -e "const fs=require('fs'),nl=String.fromCharCode(10);const m=new Map();const keys=['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','OPENAI_MODEL','LIVEKIT_URL','LIVEKIT_API_KEY','CODE_RUNNER_URL','JUDGE0_API_URL','JUDGE0_API_HOST','DAILY_CODE_RUN_LIMIT','DAILY_AI_SESSION_LIMIT','DAILY_AI_CALL_CAP','SUPABASE_SERVICE_ROLE_KEY','OPENAI_API_KEY','LIVEKIT_API_SECRET','DEEPGRAM_API_KEY','CODE_RUNNER_API_KEY','JUDGE0_API_KEY'];for(const k of keys){if(process.env[k])m.set(k,process.env[k]);}if(process.env.secrets){try{for(const[k,v]of Object.entries(JSON.parse(process.env.secrets)))m.set(k,String(v));}catch(e){console.error('secrets parse error',e.message);}}const out=[...m.entries()].map(([k,v])=>k+'='+v).join(nl)+nl;fs.writeFileSync('.env.production',out);console.log('Configured env keys:',[...m.keys()].join(','));"
               - npm run build
         artifacts:
           baseDirectory: .next
           files:
             - '**/*'
         cache:
           paths:
             - node_modules/**/*
             - .next/cache/**/*
   ```
   *(Important: when `appRoot: web` and `AMPLIFY_MONOREPO_APP_ROOT=web` are set, commands, `baseDirectory: .next`, and `cache.paths` all run relative to `web/`. Keeping `set +x` avoids printing secret values in logs while still confirming which key names were written to `.env.production`.)*
3. On GitHub, create a **Private** repository named `MockDuo`.
4. Commit and push cleanly (never adding `.env.local` or `reference/`):
   ```powershell
   git add .
   git status
   git commit -m "Prepare MockDuo for launch"
   git push -u origin main
   ```

---

## Step 4: Connect GitHub to AWS Amplify Hosting & Configure Variables

1. In the AWS Console, search for **AWS Amplify** and click **Create new app**.
2. Select **GitHub**, authorize AWS Amplify to read your **Private** `MockDuo` repository, select the repository and **`main`** branch.
3. Check **"My app is a monorepo"** and enter **`web`** as the monorepo root directory (this guarantees Amplify sets the SSR platform `WEB_COMPUTE` and pairs with `appRoot: web` in `amplify.yml`).
4. Expand **Advanced settings**:
   - Add **Environment variables**:
     - `AMPLIFY_MONOREPO_APP_ROOT` = `web`
     - `NEXT_PUBLIC_SUPABASE_URL` = your Supabase project URL
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = your Supabase publishable/anon key
     - `OPENAI_MODEL` = `gpt-6-luna`
     - `LIVEKIT_URL` = `wss://...livekit.cloud`
     - `LIVEKIT_API_KEY` = your LiveKit key
     - Optional: `CODE_RUNNER_URL=https://api.onlinecompiler.io/api/judge0` (or `JUDGE0_API_URL`), `DAILY_CODE_RUN_LIMIT=15`, `DAILY_AI_SESSION_LIMIT=3`, `DAILY_AI_CALL_CAP=50`
   - Go to **Hosting → Environment variables / Secrets** (after app creation, or under **Secrets** in App settings) and add your secret keys:
     - `SUPABASE_SERVICE_ROLE_KEY`
     - `OPENAI_API_KEY`
     - `LIVEKIT_API_SECRET`
     - `DEEPGRAM_API_KEY` *(if using Deepgram)*
     - `CODE_RUNNER_API_KEY` *(OnlineCompiler.io API key, or `JUDGE0_API_KEY` if using Judge0 RapidAPI)*
5. Ensure Amplify's IAM service role can read SSM Parameter Store (`ssm:GetParameters`, `ssm:GetParameter`, `kms:Decrypt`) if prompted when creating branch secrets, then trigger **Redeploy this version** so the build picks up all variables and secrets.
6. Wait for the build stages (**Provision → Build → Deploy**) to turn green. Copy your live URL, e.g. `https://main.d1234abcd.amplifyapp.com`.

---

## Step 5: Add the Live Amplify URL to Supabase & Google Login

If you skip this step, email verification links, password resets, and Google Sign-In will redirect back to `localhost:3000` and fail!

### A. Supabase Auth Settings
1. Open your **Supabase Dashboard → Authentication → URL Configuration**.
2. Set **Site URL** to your live Amplify URL:
   `https://main.d1234abcd.amplifyapp.com`
3. Under **Redirect URLs**, click **Add URL** and add:
   - `https://main.d1234abcd.amplifyapp.com/auth/callback`
   - `https://main.d1234abcd.amplifyapp.com/**`
   - Keep `http://localhost:3000/**` if you still test locally.
4. Click **Save changes**.
5. Under **Authentication → Providers → Email**, make sure **Confirm email** is enabled.

### B. Google OAuth Settings (when Google Login is enabled)
1. Open **Google Cloud Console → APIs & Services → Credentials → your OAuth 2.0 Client ID**.
2. Under **Authorized JavaScript origins**, add:
   - `https://main.d1234abcd.amplifyapp.com`
3. Under **Authorized redirect URIs**, keep your Supabase callback URL:
   - `https://<your-project-ref>.supabase.co/auth/v1/callback`
4. Copy the Google **Client ID** and **Client Secret** into **Supabase Dashboard → Authentication → Providers → Google** and save.

---

## Step 6: Test the Live Site, Read Logs, Roll Back & Stop All Charges

### Test the Live Deployment
1. Open your Amplify `https://...amplifyapp.com` URL in Chrome and in an Incognito window.
2. Sign up with a real email (verify confirmation link), log in, upload a small selectable-text PDF resume, run Setup device tests, start an AI Interview, and verify a Peer Interview + Report + Leaderboards work cleanly.
3. Open **DevTools → Network** during an active interview and confirm no model answers, marks, or `.env` secrets appear in responses.

### Read Build & Server Error Logs
- **Build failures:** Amplify Console → App → **Build history → click failed build → Provision / Build log**.
- **Runtime SSR errors (`/api/*` or Server Components 500s):** Amplify Console → App → **Monitoring → Logs** (opens the linked Amazon CloudWatch log groups for Amplify Compute / Next.js SSR).

### Undo (Roll Back) a Bad Deploy
- Every Git commit deployed by Amplify creates an immutable version.
- Go to **Amplify Console → App → Hosting → Deployments** (or select your `main` branch history), click the last working build, and select **Redeploy this version** — or run `git revert <bad-commit>` and `git push origin main`.

### Delete Everything to Stop All Charges
1. **AWS Amplify:** Amplify Console → App → **App settings → General → Delete app**.
2. **AWS SSM Parameters:** AWS Systems Manager → **Parameter Store** → delete parameters under `/amplify/<app-id>/...`.
3. **CloudWatch Logs:** CloudWatch → **Log groups** → delete `/aws/amplify/...` log groups if any remain.
4. **Supabase / LiveKit / RapidAPI / OpenAI:** Cancel or pause projects, delete API keys, or revoke unused subscriptions in each dashboard.
