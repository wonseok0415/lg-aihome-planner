import { expect, test } from "@playwright/test";

test("첫 주소로 들어오면 플래너 앱의 첫 화면이 열린다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/planner\/index\.html$/);
  await expect(page.getByRole("button", { name: "이 도면으로 시작" })).toBeVisible();
});
