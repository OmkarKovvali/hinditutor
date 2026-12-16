import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // Keep E2E deterministic and immune to external Google Fonts CDN stalls on CI runners
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" })
  );
});

test("pure Voice Orb (/) renders cleanly with zero console errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("/", { waitUntil: "domcontentloaded" });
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

  await page.goto("/?canvas=1", { waitUntil: "domcontentloaded" });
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

  // Verify Devanagari Target Phrase Card appears with CC off (recall-first) + instant Play & Aa toggle work
  await expect(page.getByText(/मैं ट्रैफ़िक में फँस गया था/)).toBeVisible({
    timeout: 5000,
  });
  await expect(page.getByText("380 ms")).toBeVisible();
  await expect(page.getByText("← audio_chunk")).toBeVisible();

  // Romanized Hinglish is hidden by default until Aa is tapped
  await expect(page.getByText(/main traifik mein/i)).not.toBeVisible();
  await page.getByRole("button", { name: "Toggle Romanized Hindi" }).click();
  await expect(page.getByText(/main traifik mein/i)).toBeVisible();

  // Clicking Play immediately flips to Pause and sends direct replay_phrase without LLM round-trip
  await page.getByRole("button", { name: "Play target phrase", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause target phrase", exact: true })).toBeVisible();
  await expect(page.getByText("→ replay_phrase")).toBeVisible({ timeout: 3000 });

  await page.screenshot({ path: "test-results/canvas-speaking.png" });

  // Clicking Pause cleanly interrupts replay and restores Play
  await page.getByRole("button", { name: "Pause target phrase", exact: true }).click();
  await expect(page.getByRole("button", { name: "Play target phrase", exact: true })).toBeVisible();
  await expect(page.getByText("→ barge_in")).toBeVisible({ timeout: 3000 });
  expect(errors).toEqual([]);
});
