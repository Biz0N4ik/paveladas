export type Line = { kind: "place" | "caption" | "bubble" | "end"; who: string; text: string; sub: string; low: boolean; side: "l" | "c" | "r" };

/**
 * Текст кадра: каждая строка отдельной плашкой.
 * «@ Место | уточнение»: где это. «— Имя: слова»: реплика. «< To Be Continued»: стрелка в конце. Остальное: слова рассказчика.
 * Место плашки можно задать в начале: [низ право].
 */
export function parsePanel(body: string): Line[] {
  return body.split("\n").map((s) => s.trim()).filter(Boolean).map((raw) => {
    const at = /^\[([а-яё ]+)\]\s*/i.exec(raw), where = at?.[1].toLowerCase() ?? "";
    const rest = at ? raw.slice(at[0].length) : raw;
    const said = /^[—–-]\s*(?:([^:]{1,40}):\s*)?(.+)$/.exec(rest), sign = /^([@<])\s*([^|]+?)\s*(?:\|\s*(.*))?$/.exec(rest);
    const kind = said ? "bubble" : sign ? (sign[1] === "@" ? "place" : "end") : "caption";
    return {
      kind, who: said?.[1]?.trim() ?? "", text: said ? said[2] : sign ? sign[2] : rest, sub: sign?.[3] ?? "",
      low: where.includes("низ") || ((kind === "bubble" || kind === "end") && !where.includes("верх")),
      side: where.includes("право") ? "r" : where.includes("центр") ? "c" : where.includes("лево") || kind !== "bubble" ? "l" : "r",
    };
  });
}
