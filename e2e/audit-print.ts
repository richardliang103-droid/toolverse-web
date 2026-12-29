import { expect, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

export async function checkPrint(page: Page, count: number, landscape = false) {
  const pdf = await PDFDocument.load(await page.pdf({ preferCSSPageSize: true }));
  expect(pdf.getPageCount()).toBe(count);
  for (const sheet of pdf.getPages()) {
    const { width, height } = sheet.getSize();
    expect(Math.abs(width - (landscape ? 842 : 595))).toBeLessThan(2);
    expect(Math.abs(height - (landscape ? 595 : 842))).toBeLessThan(2);
  }
}
