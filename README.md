# CrystalPulse AI

## [Sign in to the live demo](https://crystalpulse-ai.vercel.app/login)

| Role | Email | Password |
| --- | --- | --- |
| Manager | manager@crystalpulse.example | `Manager@1234` |
| Employee | employee01@crystalpulse.example | `Employee@1234` |

These accounts are shared publicly. Use synthetic information only. Submitted reviews are permanent and visible to other demo users with access to that role.

Managers need a quick way to see which monthly reviews remain and write useful feedback. Employees need private access to that feedback and a clear view of how their scores change. This synthetic demo supports one manager and 20 employees.

![Sign-in screen](screenshots/login-768.png)

## How it works

- Filter the monthly directory, review completion and dimension averages, then open a pending employee. Enter three scores, write feedback, confirm once and view the immutable result.
- Sign in as that employee to see a twelve-month timeline, original comments, a Recharts plot and changes across up to six observed reviews.
- Optionally use Gemini to turn notes into an editable draft, prepare coaching actions, discuss trends or interpret team aggregates. AI cannot submit reviews. Citations help readers check the source. Human review remains necessary.

[One-page technical overview](TECHNICAL.md) covers architecture, AI rationale and future improvements. Next.js App Router serves React, TypeScript and Tailwind CSS. Zod validates HTTP and model data. Supabase Auth and PostgreSQL enforce identity and review permissions. See [the migration](supabase/migrations/20261217000100_initial.sql).

## Local setup

Use Node 24, npm and Docker Desktop. Run from this directory. Copy .env.example to .env.local if absent. Set APP_ORIGIN to http://localhost:3000. Remove the two empty NEXT_PUBLIC_SUPABASE lines before using the Windows local helper.

```sh
npm ci
npx supabase start
node scripts/local.mjs
npm run seed
npm run dev
```

The Windows helper reads only the default local CLI stack. It appends the local URL and publishable key and creates a private .env.seed with random passwords. For manual setup, put NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local. Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_MANAGER_PASSWORD and DEMO_EMPLOYEE_PASSWORD in .env.seed. Use separate passwords of at least 14 characters. Keep the seed file off the host and out of Git. Use an isolated project with signup disabled. Apply the SQL migration once before seeding a hosted project.

Open [the login page](http://localhost:3000/login). Use manager@crystalpulse.example with the manager password. Employee accounts range from employee01@crystalpulse.example through employee20@crystalpulse.example with the employee password. Employee 13 starts with history and a pending current review. Employee 20 starts empty. Share only demo login credentials privately.

## Optional Gemini configuration

Select a structured-output model available to your dedicated free project using [Google pricing](https://ai.google.dev/gemini-api/docs/pricing). Set GEMINI_API_KEY, GEMINI_MODEL, AI_ENABLED=true and a random AI_CACHE_SECRET of at least 32 bytes on the server. Restart after changes. Use synthetic text only. Quotas and service availability vary. Leave AI_ENABLED=false to test manual operation.

## Verification

Stop other servers on port 3000 first. The integration tests write synthetic historical rows and consume a local quota bucket. Use a disposable local stack.

```sh
npm run lint
npm run typecheck
npm test
npm run build
node tests/database.mjs
npx playwright install chromium firefox webkit
npm run test:e2e
```

## Deployment

Import the approved repository into Vercel with Node 24 and the Next.js preset. Configure the public Supabase values, exact HTTPS APP_ORIGIN and server AI settings. Keep administration and seed variables local. Set the function duration above the 12-second provider deadline. Verify login, role isolation, submission, employee reload and a synthetic Gemini draft on the hosted origin before sharing. The public demo is linked above.

Shared demo accounts, limited AI grounding and missing account recovery restrict this to synthetic evaluation. Future work includes individual identities, feedback correction history and measured coaching quality.

![Manager dashboard](screenshots/manager.png)
![Employee dashboard](screenshots/employee.png)
[Local test report](REPORT.md)
