import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
await page.goto("http://localhost:5173/lacrosse/");
const bytes = await page.evaluate(async () => {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#147d67";
  ctx.fillRect(0, 0, 320, 180);
  const stream = canvas.captureStream(10);
  const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
  const chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const ready = new Promise(
    (resolve) =>
      (recorder.onstop = async () =>
        resolve(
          Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())),
        )),
  );
  recorder.start();
  const tick = setInterval(() => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(20, 20, 30, 30);
  }, 100);
  await new Promise((r) => setTimeout(r, 2000));
  clearInterval(tick);
  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  return ready;
});
await writeFile("test-results/sample.webm", Buffer.from(bytes));
await page.getByRole("button", { name: "Explore a demo" }).click();
await page
  .locator("input[type=file]")
  .first()
  .setInputFiles("test-results/sample.webm");
await page.locator("video").evaluate(
  (v) =>
    new Promise((resolve) => {
      v.onloadedmetadata = resolve;
      if (v.readyState >= 1) resolve();
    }),
);
await page.locator("video").evaluate((v) => {
  v.currentTime = 0.75;
  v.pause();
});
await page.waitForTimeout(200);
await page.keyboard.press("d");
await page
  .getByRole("button", { name: /^Field location/ })
  .click({ position: { x: 100, y: 100 } });
const time = await page.evaluate(
  () =>
    JSON.parse(sessionStorage.getItem("lacrosse-guest-session")).data.events.at(
      -1,
    ).video_time,
);
assert(Math.abs(time - 0.75) < 0.1);
await page.locator("video").evaluate((v) => {
  v.currentTime = 0.1;
});
await page.locator(".event-jump").first().click();
const seek = await page.locator("video").evaluate((v) => v.currentTime);
assert(Math.abs(seek - 0.75) < 0.1);
console.log(
  "Local video file, timestamp capture, and click-event seeking passed.",
);
await browser.close();
