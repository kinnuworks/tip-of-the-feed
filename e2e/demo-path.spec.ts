import { test, expect } from "@playwright/test";

// The demo path, against the live Oriane API (no mocks): describe a half-remembered video,
// get a real match with creator, platform, views and date, confirm it, see where else it lives.
test("describe a lost video and get it back with real data", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("searchbox", { name: /what do you remember/i });
  await expect(box).toBeVisible();
  await box.fill("dog opening the fridge to steal food");
  await box.press("Enter");

  const match = page.getByTestId("best-match");
  await expect(match).toBeVisible({ timeout: 45_000 });
  const meta = match.getByTestId("post-meta");
  for (const field of ["creator", "platform", "views", "date"]) {
    const text = (await meta.locator(`[data-field="${field}"]`).innerText()).trim();
    expect(text, `${field} is shown`).not.toEqual("");
    expect(text, `${field} is not a placeholder`).not.toMatch(/lorem|placeholder|not reported/i);
  }
  await expect(page.getByRole("link", { name: /open on/i }).first()).toHaveAttribute("href", /^https?:\/\//);

  await page.getByRole("button", { name: /yes, that's it/i }).click();
  await expect(page.getByTestId("found-shelf")).toContainText(/@/);

  await expect(page.getByTestId("where-else")).toBeVisible();
});

test("search API answers from Oriane, not a fallback", async ({ request }) => {
  const res = await request.get("/api/search?q=" + encodeURIComponent("dog opening the fridge to steal food"));
  expect(res.ok()).toBeTruthy();
  expect(res.headers()["x-data-source"]).toBe("oriane");
  const body = await res.json();
  expect(Array.isArray(body.posts)).toBeTruthy();
  expect(body.posts.length).toBeGreaterThan(0);
});
