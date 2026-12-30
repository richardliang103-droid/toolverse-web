import { expect, test, type Locator, type Page } from "@playwright/test";
import { toolManifests } from "../lib/tool-manifest";

type Flow = {
  keys?: string[];
  run: (page: Page, blocked: boolean) => Promise<void>;
};

const desktop = { width: 1280, height: 800 };
const mobile = { width: 390, height: 844 };

// 僅用於已知的實色文字與不透明純色底，不推測圖片、漸層或半透明背景。
export async function expectTextContrast(text: Locator) {
  await expect(text.first()).toBeVisible();
  const ratios = await text.evaluateAll(elements => {
    function luminance(rgb: string) {
      const channels = rgb.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
      if (!channels) throw new Error("需要不透明的 RGB 顏色 " + rgb);
      const [r, g, b] = channels.slice(1).map(value => {
        const c = Number(value) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    return elements.map(element => {
      let surface = element;
      while (surface.parentElement && getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)") {
        surface = surface.parentElement;
      }
      const fg = luminance(getComputedStyle(element).color);
      const bg = luminance(getComputedStyle(surface).backgroundColor);
      return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    });
  });
  expect(ratios.length).toBeGreaterThan(0);
  expect(Math.min(...ratios), text.toString()).toBeGreaterThanOrEqual(4.5);
}

async function checkLayout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

async function checkControls(page: Page) {
  const controls = page.locator("input:not([type=hidden]):visible, textarea:visible, select:visible, button:visible, [role=button]:visible");
  const issues = await controls.evaluateAll(elements => elements.flatMap(el => {
    if (!(el instanceof HTMLElement) || el.closest("[inert], [aria-hidden=true]")) return [];
    const label = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby")?.split(/\s+/)
      .map(id => document.getElementById(id)?.textContent).join(" ");
    const button = el.matches("button, [role=button]");
    const name = label || (button ? el.innerText : Array.from((el as HTMLInputElement).labels ?? [], l => l.innerText).join(" "));
    const unreachable = button && !el.matches(":disabled, [aria-disabled=true]") && el.tabIndex < 0
      && !el.closest("[role=tablist], [role=grid], [role=toolbar]");
    return !name?.trim() || unreachable ? [el.outerHTML.slice(0, 180)] : [];
  }));
  expect(issues, "缺少可存取名稱或無法用 Tab 聚焦").toEqual([]);
  await expect(page.locator('[role=button] input[type=file]:visible')).toHaveCount(0);
  await expect(page.locator(".error-message:visible:not([role=alert]):not([role=status]):not([role=alert] *)")).toHaveCount(0);
}

export function auditBatch(_batch: number, flows: Record<string, Flow>) {
  const manifestSlugs = new Set(toolManifests.map(tool => tool.slug));
  const slugs = Object.keys(flows);
  const unknown = slugs.filter(slug => !manifestSlugs.has(slug));
  expect(unknown, "E2E 巡檢包含未登記於 tool-manifest 的 slug").toEqual([]);
  test.use({ serviceWorkers: "block", contextOptions: { reducedMotion: "reduce" } });
  for (const slug of slugs) {
    const { keys, run } = flows[slug];
    const scenarios = [
      { viewport: desktop, storage: "normal" },
      { viewport: mobile, storage: "normal" },
      ...(keys ? [{ viewport: desktop, storage: "corrupt" }, { viewport: mobile, storage: "blocked" }] : []),
    ];
    for (const { viewport, storage } of scenarios) {
      test(`${slug} · ${viewport.width} · ${storage}`, async ({ page, baseURL }) => {
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(error.message));
        page.on("console", message => {
          if (message.type() === "error" || /hydration|did not match|server rendered HTML/i.test(message.text())) {
            errors.push(message.text());
          }
        });
        await page.route("**/*", route => {
          const url = new URL(route.request().url());
          if (url.origin === baseURL && !url.pathname.startsWith("/api/")) return route.continue();
          errors.push("非預期請求 " + url.origin + url.pathname);
          return route.abort();
        });
        await page.setViewportSize(viewport);
        if (storage === "corrupt") {
          await page.addInitScript(names => {
            for (const key of names) localStorage.setItem(key, "{broken");
          }, keys ?? []);
        } else if (storage === "blocked") {
          await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
            get() { throw new DOMException("Storage denied", "SecurityError"); },
          }));
        }
        const response = await page.goto("/tools/" + slug);
        expect(response?.status()).toBe(200);
        expect(errors).toEqual([]);
        await expect(page.locator("h1").first()).toBeVisible();
        const html = page.locator("html");
        await expect(html).toHaveAttribute("data-theme", "light");
        await checkLayout(page);
        const toggle = page.getByRole("button", { name: "切換深淺色主題" });
        // 分帳及現場問答頁沒有共用頁首，直接切換與 layout 相同的主題屬性。
        if (slug === "expense-splitter" || slug === "live-quiz") await html.evaluate(el => el.setAttribute("data-theme", "dark"));
        else await toggle.press("Enter");
        await expect(html).toHaveAttribute("data-theme", "dark");
        await checkLayout(page);
        await checkControls(page);
        if (viewport.width === desktop.width) {
          if (slug === "expense-splitter" || slug === "live-quiz") await html.evaluate(el => el.setAttribute("data-theme", "light"));
          else await toggle.press("Space");
          await expect(html).toHaveAttribute("data-theme", "light");
        }
        await run(page, storage === "blocked");
        await checkLayout(page);
        await checkControls(page);
        expect(errors).toEqual([]);
      });
    }
  }
}
