import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  appendFileSync,
  writeFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
const env = JSON.parse(
  execFileSync(
    "cmd.exe",
    ["/d", "/c", "node_modules\\.bin\\supabase.cmd status -o json"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ),
);
const url = env.API_URL,
  key = env.PUBLISHABLE_KEY || env.ANON_KEY,
  admin = env.SERVICE_ROLE_KEY || env.SECRET_KEY;
if (!key || !admin || url !== "http://127.0.0.1:54321")
  throw Error("Expected default local stack");
const local = existsSync(".env.local")
  ? readFileSync(".env.local", "utf8")
  : "";
if (!local.includes("NEXT_PUBLIC_SUPABASE_URL="))
  appendFileSync(
    ".env.local",
    "\nNEXT_PUBLIC_SUPABASE_URL=" +
      url +
      "\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" +
      key +
      "\n",
  );
if (!existsSync(".env.seed"))
  writeFileSync(
    ".env.seed",
    [
      "NEXT_PUBLIC_SUPABASE_URL=" + url,
      "SUPABASE_SERVICE_ROLE_KEY=" + admin,
      "DEMO_MANAGER_PASSWORD=" + randomBytes(18).toString("hex"),
      "DEMO_EMPLOYEE_PASSWORD=" + randomBytes(18).toString("hex"),
    ].join("\n"),
    { flag: "wx" },
  );
