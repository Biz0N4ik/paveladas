import type { Field } from "./entities";

export class UserError extends Error {}

/** Разбирает форму по описанию полей. Неизвестные поля формы игнорируются. */
export function parseFields(fields: Field[], form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.type === "image") continue;
    const raw = form.get(f.key);
    const s = typeof raw === "string" ? raw.replace(/\r\n/g, "\n").trim() : "";
    const fail = (m: string): never => { throw new UserError(`«${f.label}»: ${m}`); };
    if (f.required && !s) fail("заполните поле");
    switch (f.type) {
      case "check": out[f.key] = raw === "on"; break;
      case "text": case "area":
        if (s.length > (f.type === "text" ? 300 : 60000)) fail("слишком длинный текст");
        out[f.key] = s || (f.def ?? (f.key === "body" ? "" : null)); break;
      case "int": {
        if (!s) { out[f.key] = f.def ?? null; break; }
        const n = Number(s.replace("−", "-"));
        if (!Number.isInteger(n) || n < (f.min ?? -1e9) || n > (f.max ?? 1e9)) fail(`нужно целое число от ${f.min} до ${f.max}`);
        out[f.key] = n; break;
      }
      case "decimal": {
        if (!s) { out[f.key] = null; break; }
        const n = Number(s.replace(",", "."));
        if (!(n >= 0 && n < 99999)) fail("нужно число не меньше нуля");
        out[f.key] = n; break;
      }
      case "date":
        if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) fail("неверная дата");
        out[f.key] = s || null; break;
      case "select":
        if (!s && f.optional) { out[f.key] = null; break; }
        if (!Object.hasOwn(f.options, s)) fail("неизвестное значение");
        out[f.key] = f.key === "hit_die" ? Number(s) : s; break;
      case "visibility": {
        const m = /^character:([0-9a-f-]{36})$/.exec(s);
        if (!m && s !== "party" && s !== "gm") fail("выберите, кто видит запись");
        out.visibility = m ? "character" : s;
        out.character_id = m ? m[1] : null;
      }
    }
  }
  return out;
}

const IMAGES = ["image/webp", "image/jpeg", "image/png", "image/avif"];
export async function parseImage(form: FormData, key = "image"): Promise<{ mime: string; bytes: Buffer } | null> {
  const file = form.get(key);
  if (!(file instanceof File) || !file.size) return null;
  if (!IMAGES.includes(file.type)) throw new UserError("Картинка должна быть WebP, JPEG, PNG или AVIF");
  if (file.size > 4 * 1024 * 1024) throw new UserError("Картинка больше 4 МБ: уменьшите её");
  return { mime: file.type, bytes: Buffer.from(await file.arrayBuffer()) };
}

/** Понятный текст ошибки. Внутренние подробности базы наружу не отдаём. */
export function humanError(e: unknown): string {
  if (e instanceof UserError) return e.message;
  const { code, message } = e as { code?: string; message?: string };
  if (code === "P0001" || (code === "42501" && /^[А-ЯЁ«]/.test(message ?? ""))) return message!;
  if (code === "42501") return "Недостаточно прав";
  if (code === "23514") return "Значение вне допустимых пределов";
  if (code === "23505") return "Такая запись уже есть";
  console.error(e);
  return "Не получилось сохранить. Попробуйте ещё раз";
}
