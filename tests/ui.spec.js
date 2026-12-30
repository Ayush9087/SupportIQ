import { test, expect } from "@playwright/test";
test("tracking shows the delivery date without reloading the workspace", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const field = page.getByLabel("Support question");
  await field.waitFor();
  let reloads = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/home")) reloads++;
  });
  await field.fill("Mera order ORD1024 kab aayega?");
  await field.press("Enter");
  await expect(
    page.getByRole("button", { name: "Helpful", exact: true }),
  ).toBeVisible();
  expect(reloads).toBe(0);
  const tracking = page.locator(".answer .shipment");
  await expect(tracking).toContainText("In transit");
  await expect(tracking.locator("time")).toHaveAttribute(
    "datetime",
    /^\d{4}-\d{2}-\d{2}$/,
  );
  for (const width of [320, 390, 840, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await expect(tracking).toBeInViewport();
    if ([390, 1440].includes(width)) {
      await page.screenshot({
        path: testInfo.outputPath("tracking-" + width + ".png"),
        fullPage: true,
      });
    }
    expect(
      await page
        .locator(".scroll")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await tracking.click();
  await expect(page.getByRole("dialog")).toContainText("ORD1024");
});
test("workspace search, order timeline and status drill-down", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Track order" }).waitFor();
  await page.keyboard.press("Control+k");
  const find = page.getByRole("textbox", { name: "Search workspace" });
  await expect(find).toBeFocused();
  await find.fill("#ORD1024");
  await find.press("Enter");
  await expect(page.getByLabel("Order progress")).toContainText("In transit");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Admin console" }).click();
  await page.locator(".barRow").filter({ hasText: "Delayed" }).click();
  await expect(page.locator('.filters [aria-pressed="true"]')).toContainText(
    "Delayed",
  );
  await expect(page.locator(".section .row .badge").first()).toHaveText(
    "Delayed",
  );
  await page.getByRole("textbox", { name: "Search" }).fill("#ORD1024");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".section .row").first()).toContainText("ORD1024");
  for (const width of [320, 390, 840, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page
        .locator(".scroll")
        .evaluate((n) => n.scrollWidth <= n.clientWidth),
    ).toBe(true);
  }
});
test("selected order to human review and response", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Return an item").click();
  await page
    .getByRole("dialog")
    .getByText("Orbit Smartwatch", { exact: true })
    .click();
  await expect(page.getByText(/within the 7-day/)).toBeVisible();
  await button("Returns & exchanges").click();
  await expect(page.getByRole("dialog")).toContainText("original packaging");
  await button("Close").click();
  await button("Helpful").click();
  await expect(button("Helpful")).toHaveAttribute("aria-pressed", "true");
  await button("Create ticket").click();
  await button("Confirm and send").click();
  await expect(page.getByRole("heading", { name: "My tickets" })).toBeVisible();
  await button("Admin console").click();
  await page.locator(".section .row").first().click();
  await page
    .getByLabel("Reply to customer")
    .fill("We will review your return.");
  await page
    .getByRole("dialog")
    .getByRole("combobox")
    .selectOption("In review");
  await button("Save reply").click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await button("Evaluations").click();
  await button("Run evaluation").click();
  await expect(page.getByText("20/20")).toHaveCount(3);
  await button("Customer view").click();
  await page.getByRole("button", { name: /^My tickets/ }).click();
  await page.locator(".section .row").first().click();
  await expect(page.getByRole("dialog")).toContainText(
    "We will review your return.",
  );
  await button("Close").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Toggle navigation").click();
  await button("New chat").click();
  await page
    .getByLabel("Support question")
    .fill("Mera order ORD1024 kab aayega?");
  await button("Send question").click();
  await expect(
    page
      .locator(".answer .shipmentDate")
      .filter({ hasText: "Estimated delivery" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
