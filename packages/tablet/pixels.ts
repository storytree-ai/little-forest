import type { Page } from "playwright";

// A screenshot's pixels, four bytes each (red, green, blue, alpha), row by row, as the browser decodes them. They leave
// the page as one string of bytes: as a list of numbers a whole picture's take most of a minute.
export async function pixelsOf(page: Page, png: Buffer): Promise<Buffer> {
  const bytes = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const pixels = new Blob([context.getImageData(0, 0, bitmap.width, bitmap.height).data]);
    return new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done((reader.result as string).split(",")[1]!);
      reader.readAsDataURL(pixels);
    });
  }, png.toString("base64"));
  return Buffer.from(bytes, "base64");
}
