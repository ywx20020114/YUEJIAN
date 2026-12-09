import { appConfig } from "@/lib/config";

/**
 * 学术论文标题全中文翻译服务（零成本国内直连方案）。
 *
 * 优先级级联：
 * 1. 若配置了兼容 OpenAI 的大模型 API（LLM_API_KEY），优先使用大模型进行科研级精确翻译；
 * 2. 零成本默认模式使用有道翻译移动端接口（m.youdao.com，国内直连无需代理）；
 * 3. 若有道临时限流，自动降级尝试 Google Translate 免费接口；
 * 4. 极端离线情况下返回原文，保证抓取链路绝不中断。
 */
export class TitleTranslatorService {
  private static readonly CJK_REGEX = /[\u4e00-\u9fa5]/;

  public static hasChinese(text: string): boolean {
    return TitleTranslatorService.CJK_REGEX.test(text);
  }

  /**
   * 将英文论文完整标题翻译为准确、流畅的中文题目（不做截断）。
   */
  public static async translateTitleToChinese(rawTitle: string): Promise<string> {
    const cleanTitle = rawTitle.replace(/\s+/g, " ").trim();
    if (!cleanTitle) return cleanTitle;

    // 1. 优先尝试已配置的 LLM
    if (appConfig.llm.apiKey && appConfig.llm.baseUrl) {
      const llmTitle = await TitleTranslatorService.translateViaLLM(cleanTitle);
      if (llmTitle) return llmTitle;
    }

    // 2. 国内直连有道翻译（0 成本主力）
    const youdaoTitle = await TitleTranslatorService.translateViaYoudao(cleanTitle);
    if (youdaoTitle) return youdaoTitle;

    // 3. 备选 Google GT 免费接口
    const googleTitle = await TitleTranslatorService.translateViaGoogle(cleanTitle);
    if (googleTitle) return googleTitle;

    return cleanTitle;
  }

  private static async translateViaLLM(title: string): Promise<string | null> {
    try {
      const endpoint = `${appConfig.llm.baseUrl.replace(/\/$/, "")}/chat/completions`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${appConfig.llm.apiKey}`,
        },
        body: JSON.stringify({
          model: appConfig.llm.model,
          messages: [
            {
              role: "user",
              content: `请将以下材料/半导体领域的英文论文标题准确完整地翻译成中文科研题目，保留专业缩写（如 OFET、OLED、OPV、OECT、TADF、GIWAXS、Y6、PM6 等），不要添加前缀或省略号，只输出翻译后的中文标题本身：\n${title}`,
            },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const translated = json?.choices?.[0]?.message?.content?.trim();
      if (translated && TitleTranslatorService.hasChinese(translated)) {
        return translated.replace(/^["“]|["”]$/g, "").trim();
      }
      return null;
    } catch {
      return null;
    }
  }

  public static async translateViaYoudao(title: string): Promise<string | null> {
    try {
      const body = new URLSearchParams({
        inputtext: title,
        type: "EN2ZH_CN",
      });
      const res = await fetch("https://m.youdao.com/translate", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
        },
        body: body.toString(),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const html = await res.text();
      const match = html.match(/id="translateResult"[^>]*>\s*<li>([\s\S]*?)<\/li>/i);
      if (!match) return null;
      const decoded = match[1]
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, " ")
        .trim();
      return TitleTranslatorService.hasChinese(decoded) ? decoded : null;
    } catch {
      return null;
    }
  }

  private static async translateViaGoogle(title: string): Promise<string | null> {
    try {
      const url = new URL("https://translate.googleapis.com/translate_a/single");
      url.searchParams.set("client", "gtx");
      url.searchParams.set("sl", "en");
      url.searchParams.set("tl", "zh-CN");
      url.searchParams.set("dt", "t");
      url.searchParams.set("q", title);

      const res = await fetch(url.toString(), {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as unknown[];
      if (!Array.isArray(json) || !Array.isArray(json[0])) return null;
      const joined = (json[0] as unknown[])
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
        .join("")
        .trim();
      return TitleTranslatorService.hasChinese(joined) ? joined : null;
    } catch {
      return null;
    }
  }
}
