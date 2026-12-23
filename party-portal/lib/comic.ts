export type Line = { bubble: boolean; who: string; text: string; low: boolean; side: "l" | "c" | "r" };

/** Текст кадра: каждая строка отдельной плашкой. «— Имя: реплика» становится репликой, остальное словами рассказчика. Место можно задать в начале: [низ право]. */
export function parsePanel(body: string): Line[] {
  return body.split("\n").map((s) => s.trim()).filter(Boolean).map((raw) => {
    const at = /^\[([а-яё ]+)\]\s*/i.exec(raw), where = at?.[1].toLowerCase() ?? "";
    const rest = at ? raw.slice(at[0].length) : raw, said = /^[—–-]\s*(?:([^:]{1,40}):\s*)?(.+)$/.exec(rest);
    return {
      bubble: !!said, who: said?.[1]?.trim() ?? "", text: said ? said[2] : rest,
      low: where.includes("низ") || (!!said && !where.includes("верх")),
      side: where.includes("право") ? "r" : where.includes("центр") ? "c" : where.includes("лево") || !said ? "l" : "r",
    };
  });
}
