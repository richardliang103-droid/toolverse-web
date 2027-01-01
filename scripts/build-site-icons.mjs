import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const asset = name => new URL(`../public/${name}`, import.meta.url);
const svg = await readFile(asset("favicon.svg"));
const paper = "#faf8f2";

// 直接在目標尺寸繪製 16 格的 SVG，保留鎖扣和箱蓋之間的單像素邊界。
function render(size, artwork = size) {
  const image = sharp(svg, { density: 72 * artwork / 16 });
  if (artwork < size) {
    const inset = (size - artwork) / 2;
    image.flatten({ background: paper }).extend({
      top: inset, right: inset, bottom: inset, left: inset, background: paper,
    });
  }
  return image.png({ compressionLevel: 9 }).toBuffer();
}

// ICO 的 6 位元組檔頭後，每個尺寸有一筆 16 位元組的目錄，指向各自的 PNG。
async function faviconIco(sizes) {
  const images = await Promise.all(sizes.map(size => render(size)));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((image, i) => {
    const entry = 6 + 16 * i;
    header[entry] = header[entry + 1] = sizes[i];
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(image.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  });
  return Buffer.concat([header, ...images]);
}

await writeFile(asset("favicon.ico"), await faviconIco([16, 32, 48]));
await writeFile(asset("favicon.png"), await render(64));
await writeFile(asset("apple-touch-icon.png"), await render(180, 144));
// 讓 Android 的圓形與圓角遮罩保留整個工具箱。
await writeFile(asset("icon-192.png"), await render(192, 132));
await writeFile(asset("icon-512.png"), await render(512, 352));
