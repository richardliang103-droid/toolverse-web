import { expect, test } from "@playwright/test";

test("去背 PNG 新增與重新載入後保留透明、半透明及不透明像素", async ({ page }) => {
  await page.goto("/tools/event-lottery");
  const prizes = page.getByText("獎項管理", { exact: true });
  await prizes.click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 300;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "rgba(255,0,0,0.5)";
    ctx.fillRect(400, 0, 400, 300);
    ctx.fillStyle = "black";
    ctx.fillRect(800, 0, 400, 300);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByPlaceholder("獎項名稱", { exact: true }).fill("去背測試");
  await page.getByLabel("上傳新獎項的獎品圖片").setInputFiles({
    name: "prize.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  });
  await expect(page.locator("#new-prize-image")).toHaveText("更換獎品圖片");
  await page.getByRole("button", { name: "手動新增獎項", exact: true }).click();
  const thumb = page.locator("img.event-lottery-prize-thumb").first();
  await expect(thumb).toBeVisible();
  await page.reload();
  await prizes.click();
  await expect(thumb).toBeVisible();
  const alpha = await thumb.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, 300, 150);
    return [50, 150, 250].map(x => ctx.getImageData(x, 75, 1, 1).data[3]);
  });
  expect(alpha[0]).toBe(0);
  expect(alpha[1]).toBeCloseTo(128, -1);
  expect(alpha[2]).toBe(255);
});
