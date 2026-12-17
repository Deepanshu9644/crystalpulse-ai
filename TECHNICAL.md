# CrystalPulse AI
### Monthly performance check-ins for a 20-person team

A manager records output quality, attendance and teamwork on a five-point scale, then publishes written feedback. Employees can revisit the exact feedback, compare recent months and prepare questions for a check-in. All accounts and observations are synthetic.

**Request path.** React components use same-origin Next.js App Router endpoints. Supabase Auth verifies email and password. Each protected request verifies the user, resolves a profile and checks the required role. The server queries PostgreSQL using the caller's session. Only the separate local seed process uses administrative credentials.

**Data integrity.** Each profile references an Auth identity. Each employee has an assigned manager. Row-level security restricts review reads to the employee and their assigned manager. Column grants restrict writes, a trigger checks assignment and Kolkata calendar dates, and a unique employee/month constraint resolves competing submissions. Reviews are immutable in the application.

**AI rationale.** Rewriting rough observations and proposing discussion questions require contextual language judgment. Gemini receives reduced synthetic evidence on demand. The server validates structured responses and citations. A manager can edit or discard a suggestion before submitting. Team insights receive counts and means only. PostgreSQL limits generation attempts and signed results can be reused for up to a day, excluding feedback drafts. A provider failure leaves the form and history available.

**Measurement.** TypeScript computes means and changes over up to six observations in twelve months. Missing months stay empty. Test a draft by comparing it with the source notes and timing manual and assisted edits. No efficiency gain has been measured.

**Operation.** Use Node 24, apply the migration, configure the local environment, seed accounts and run the Next.js server as described in the README. Hosting and repository publication await approval. Before real use, replace shared accounts, add audit and correction workflows, and establish retention, privacy and model evaluation policies.
