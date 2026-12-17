import { test, expect, type Page } from "@playwright/test";
async function login(p: Page, user: string) {
  await p.goto("/login");
  await p.locator("[name=email]").fill(user + "@crystalpulse.example");
  await p
    .locator("[name=password]")
    .fill(
      (user === "manager"
        ? process.env.DEMO_MANAGER_PASSWORD
        : process.env.DEMO_EMPLOYEE_PASSWORD)!,
    );
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(user === "manager" ? "**/manager" : "**/employee");
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
}
async function width(p: Page) {
  await expect
    .poll(() =>
      p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
}
test("role views, responsive directory and history", async ({
  page: p,
  browserName,
}) => {
  await login(p, "manager");
  await expect(p.locator(".person")).toHaveCount(20);
  await width(p);
  for (const widthPx of [360, 768, 1440]) {
    await p.setViewportSize({ width: widthPx, height: 960 });
    await width(p);
  }
  if (browserName === "chromium")
    await p.screenshot({ path: "screenshots/manager.png" });
  await p.getByLabel("Search employees").fill("01");
  await expect(p.locator(".person")).toHaveCount(1);
  await p.getByLabel("Status").selectOption("pending");
  await expect(p.locator(".person")).toHaveCount(0);
  if (browserName !== "chromium") await p.getByLabel("Menu").click();
  await p.getByText("Dark mode").click();
  await p.getByText("Sign out").click();
  await p.waitForURL("**/login");
  expect((await p.request.get("/api/auth/me")).status()).toBe(401);
  await login(p, "employee01");
  await expect(p.getByText("Feedback timeline")).toBeVisible();
  await width(p);
  for (const widthPx of [360, 768, 1440]) {
    await p.setViewportSize({ width: widthPx, height: 960 });
    await width(p);
  }
  expect((await p.request.get("/api/manager/employees")).status()).toBe(403);
  expect(
    (await p.request.get("/api/employee/reviews?employeeId=other")).status(),
  ).toBe(400);
  if (browserName === "chromium")
    await p.screenshot({ path: "screenshots/employee.png" });
});
test("save once and read as employee", async ({ page: p, browserName }) => {
  test.skip(browserName !== "chromium");
  await login(p, "manager");
  let m = "2019-01";
  for (let year = 2019; year >= 1900; year--) {
    m = year + "-01";
    const team = (
      await (await p.request.get("/api/manager/employees?month=" + m)).json()
    ).data;
    if (!team.employees[12].review) break;
  }
  await p.goto("/manager?month=" + m);
  await p.getByLabel("Review Employee 13").click();
  for (const k of ["outputQuality", "attendance", "teamwork"])
    await p.locator("input[name=" + k + '][value="4"]').check();
  await p.locator("textarea").last().fill("Synthetic handoff feedback");
  await p.locator("textarea").first().fill("Shared a checklist");
  await p.getByRole("checkbox").check();
  if (process.env.AI_ENABLED !== "true") {
    await p.getByText("Generate draft").click();
    await expect(p.locator("p[role=alert]")).toContainText("unavailable");
  }
  p.once("dialog", (d) => d.accept());
  await p.getByText("Submit review").click();
  await expect(p.getByLabel("View Employee 13")).toBeVisible();
  await p.getByText("Sign out").click();
  await p.waitForURL("**/login");
  await login(p, "employee13");
  await p.goto("/employee?month=" + m);
  await p.reload();
  await expect(p.getByText("Synthetic handoff feedback")).toBeVisible();
});
test("request defenses and concurrent POST", async ({
  page: p,
  browserName,
}) => {
  test.skip(browserName !== "chromium");
  const http = p.request;
  const headers = { Origin: "http://localhost:3000" };
  expect(
    (
      await http.post("/api/auth/login", {
        headers: { Origin: "https://example.invalid" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await http.post("/api/auth/login", {
        headers,
        data: { large: "x".repeat(17000) },
      })
    ).status(),
  ).toBe(413);
  expect((await http.get("/api/manager/employees")).status()).toBe(401);
  await login(p, "manager");
  const get = await http.get("/api/manager/employees");
  expect(get.headers()["cache-control"]).toContain("no-store");
  const people = (await get.json()).data.employees;
  const data = {
    employeeId: people[14].id,
    reviewMonth: "1997-08",
    scores: { outputQuality: 4, attendance: 3, teamwork: 5 },
    comment: "Synthetic concurrent submission",
  };
  for (let i = 1997; i >= 1900; i--) {
    data.reviewMonth = i + "-08";
    const roster = (
      await (
        await http.get("/api/manager/employees?month=" + data.reviewMonth)
      ).json()
    ).data;
    if (!roster.employees[14].review) break;
  }
  const post = (body: unknown) =>
    http.post("/api/manager/reviews", { headers, data: body });
  expect(
    (await post({ ...data, managerId: crypto.randomUUID() })).status(),
  ).toBe(422);
  expect(
    (await post({ ...data, employeeId: crypto.randomUUID() })).status(),
  ).toBe(404);
  expect(
    (await Promise.all([post(data), post(data)])).map((x) => x.status()).sort(),
  ).toEqual([201, 409]);
  expect((await http.get("/api/employee/reviews")).status()).toBe(403);
});
