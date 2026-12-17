"use client";
import { useState, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Activity,
  Moon,
  Sun,
  Eye,
  EyeOff,
  Menu,
  LayoutDashboard,
  LogOut,
} from "lucide-react";
import { api, explain } from "./http";
import { today, type Profile, type History, type Team } from "@/domain";
import Manager from "./Manager";
import Employee from "./Employee";
import Review from "./Review";
const brand = (
  <div className="brand">
    <span>
      <Activity size={23} />
    </span>
    <div>
      CrystalPulse AI<small>Monthly check-ins</small>
    </div>
  </div>
);
export default function Workspace() {
  const path = usePathname(),
    params = useSearchParams(),
    month = params.get("month") || today();
  const [dark, setDark] = useState(false),
    [open, menu] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [visible, show] = useState(false);
  const [account, set] = useState<Profile>(),
    [data, load] = useState<Team | History>();
  useEffect(() => {
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    Promise.resolve().then(() =>
      setDark(
        (localStorage.theme ??
          (matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light")) === "dark",
      ),
    );
    if (path !== "/login")
      api<Profile>("auth/me")
        .then(async (p) => {
          if (!(
            path === "/" + p.role ||
            (p.role === "manager" &&
              ["/manager/reviews/new", "/manager/reviews/view"].includes(path))
          )) {
            location.replace("/" + p.role);
            return;
          }
          set(p);
          load(
            await api<Team | History>(
              (p.role === "manager"
                ? "manager/employees"
                : "employee/reviews") +
                "?month=" +
                encodeURIComponent(month),
            ),
          );
        })
        .catch((e) => fail(explain(e)));
    return () => window.removeEventListener("pageshow", restore);
  }, [path, month]);
  const theme = (
    <button
      className="quiet"
      onClick={() => {
        localStorage.theme = dark ? "light" : "dark";
        setDark(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
      {dark ? "Light" : "Dark"} mode
    </button>
  );
  const problem = error && <p role="alert">{error}</p>;
  if (path === "/login")
    return (
      <div className="login" data-dark={dark}>
        <div className="absolute top-4 right-4">{theme}</div>
        <section>
          {brand}
          <h1>Welcome back</h1>
          <p>Sign in to your review workspace.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              fail("");
              try {
                const p = await api<Profile>(
                  "auth/login",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
                location.replace("/" + p.role);
              } catch (err) {
                fail(explain(err));
                wait(false);
              }
            }}
          >
            <label>
              Email address
              <input
                type="email"
                name="email"
                autoComplete="username"
                required
                placeholder="manager@crystalpulse.example"
              />
            </label>
            <label>
              Password
              <div className="relative">
                <input
                  name="password"
                  autoComplete="current-password"
                  type={visible ? "text" : "password"}
                  required
                />
                <button
                  type="button"
                  className="quiet absolute right-0 top-0"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            {problem}
            <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <footer>
            Demo accounts only. Use manager or employee01–20 at
            @crystalpulse.example with your supplied password.
          </footer>
        </section>
      </div>
    );
  const home = account
    ? "/" + account.role + "?month=" + encodeURIComponent(month)
    : "/login";
  const detail = path.startsWith("/manager/reviews/");
  const content = () => {
    if (!data)
      return error ? (
        <a href={home}>Return to dashboard</a>
      ) : (
        <div role="status" aria-label="Loading" className="skeleton" />
      );
    if ("reviews" in data) return <Employee data={data} />;
    if (!detail) return <Manager data={data} />;
    const person = data.employees.find(
      (p) => p.id === params.get("employeeId"),
    );
    return person && (person.review || path.endsWith("/new")) ? (
      <Review person={person} month={month} />
    ) : (
      <p>Employee unavailable.</p>
    );
  };
  return (
    <div className="app" data-dark={dark}>
      <aside>
        {brand}
        <button
          aria-label="Menu"
          aria-expanded={open}
          className="quiet lg:hidden!"
          onClick={() => menu(!open)}
        >
          <Menu />
        </button>
        <nav data-open={open}>
          <a className="active" href={home}>
            <LayoutDashboard />
            Dashboard
          </a>
          <div className="mt-auto">
            {theme}
            <button
              className="quiet"
              disabled={busy}
              onClick={async () => {
                wait(true);
                try {
                  await api("auth/logout", {});
                  location.replace("/login");
                } catch (e) {
                  fail(explain(e));
                  wait(false);
                }
              }}
            >
              <LogOut />
              Sign out
            </button>
          </div>
          <div className="identity">
            <b>{account?.displayName}</b>
            <small className="capitalize">{account?.role}</small>
          </div>
        </nav>
      </aside>
      <main>
        {account && !detail && (
          <header>
            <div>
              <small className="eyebrow">{account.role} workspace</small>
              <h1>
                {account.role === "manager"
                  ? "Monthly check-ins"
                  : "My performance"}
              </h1>
            </div>
            <label>
              {account.role === "employee" ? "Through month" : "Review month"}
              <input
                type="month"
                value={month}
                max={today()}
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid)
                    location.assign(path + "?month=" + e.target.value);
                }}
              />
            </label>
          </header>
        )}
        {problem}
        {content()}
      </main>
    </div>
  );
}
