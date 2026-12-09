import { expect, test } from "@playwright/test";

test("pure Voice Orb (/) renders cleanly with zero console errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Start Hindi voice call" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Test" })).toBeVisible();

  await page.screenshot({ path: "test-results/orb-idle.png" });
  expect(errors).toEqual([]);
});

test("Testing Canvas (?canvas=1) runs full mocked PCM voice turn with zero API keys", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/?canvas=1");
  await expect(page.getByText("Testing Canvas")).toBeVisible();

  // Start mocked call (animated orb button uses force: true so CSS breathe doesn't delay stability)
  await page
    .getByRole("button", { name: "Start Hindi voice call" })
    .click({ force: true });
  await expect(page.getByText(/Mock Canvas Session/)).toBeVisible();

  // Inject an English "how do I say..." turn via the Testing Canvas
  await page
    .getByRole("button", { name: /Ask in English/i })
    .click();

  // Verify bilingual reply caption + latency pill + wire log appear cleanly
  await expect(page.getByText(/मैं ट्रैफ़िक में फँस गया था/)).toBeVisible({
    timeout: 5000,
  });
  await expect(page.getByText("380 ms")).toBeVisible();
  await expect(page.getByText("← audio_chunk")).toBeVisible();

  await page.screenshot({ path: "test-results/canvas-speaking.png" });
  expect(errors).toEqual([]);
});
