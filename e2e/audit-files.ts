import { type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

export async function png(page: Page, width = 96, height = 64) {
  const data = await page.evaluate(([w, h]) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#5f83a8";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#cf7f8d";
    ctx.fillRect(0, 0, w / 2, h);
    return canvas.toDataURL().split(",")[1];
  }, [width, height]);
  return { name: "sample.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

export async function download(page: Page, name: RegExp) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name }).click();
  return readFile(await (await pending).path());
}
