"use client";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentProps } from "react";

/** Личный адрес: /k/<ключ>. Внутри кабинета все пути пишутся без него. */
export const useBase = () => /^\/k\/[^/]+/.exec(usePathname() ?? "")?.[0] ?? "";

export default function Link({ href, ...rest }: Omit<ComponentProps<typeof NextLink>, "href"> & { href: string }) {
  return <NextLink href={useBase() + href} {...rest} />;
}
/** Обычная ссылка: файлы и картинки. */
export function A({ href, ...rest }: ComponentProps<"a"> & { href: string }) {
  return <a href={useBase() + href} {...rest} />;
}
export function Media({ id, ...rest }: Omit<ComponentProps<"img">, "src" | "id"> & { id: string }) {
  return <img src={`${useBase()}/media/${id}`} {...rest} />;
}

/** Личная ссылка человека с кнопкой «Скопировать». */
export function CopyLink({ path, name }: { path: string; name: string }) {
  const [origin, setOrigin] = useState(""), [done, setDone] = useState(false);
  useEffect(() => setOrigin(location.origin), []);
  return <div className="copy">
    <input readOnly value={origin + path} aria-label={`Ссылка: ${name}`} onFocus={(e) => e.currentTarget.select()} />
    <button type="button" className="btn" onClick={async (e) => {
      const input = e.currentTarget.previousElementSibling as HTMLInputElement;
      // во встроенных окнах буфер обмена бывает закрыт: тогда копируем выделением
      try { await navigator.clipboard.writeText(input.value); } catch { input.select(); document.execCommand("copy"); }
      setDone(true); setTimeout(() => setDone(false), 2000);
    }}>{done ? "Скопировано" : "Скопировать"}</button>
  </div>;
}
