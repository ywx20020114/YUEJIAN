import { describe, expect, it, vi } from "vitest";
import { TitleTranslatorService } from "@/core/translators/title-translator";

describe("TitleTranslatorService", () => {
  it("应正确检测中文字符是否存在", () => {
    expect(TitleTranslatorService.hasChinese("基于Y6的高效有机太阳能电池")).toBe(true);
    expect(TitleTranslatorService.hasChinese("High Efficiency Organic Solar Cells")).toBe(false);
  });

  it("在有道翻译返回有效中文结果时应完整返回不截断", async () => {
    const mockHtml = `<ul id="translateResult"><li>基于非富勒烯受体Y6的高效有机太阳能电池</li></ul>`;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(mockHtml, { status: 200 })
    );

    const translated = await TitleTranslatorService.translateTitleToChinese(
      "High-Efficiency Organic Solar Cells Based on Non-Fullerene Acceptor Y6"
    );

    expect(translated).toBe("基于非富勒烯受体Y6的高效有机太阳能电池");
    fetchSpy.mockRestore();
  });
});
