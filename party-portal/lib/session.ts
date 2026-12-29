import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getDb, type Tx } from "./db";

/** screen: ссылка телевизора. Она открывает только экран и не пускает в остальной кабинет. */
export type User = { id: string; name: string; role: "player" | "gm" | "screen"; slug: string | null };

/** Ключ из адреса /k/<ключ>/… Заголовок ставит только proxy.ts, присланный снаружи он стирает. */
const key = async () => (await headers()).get("x-portal-key");
/** Начало личного адреса для серверных переходов. */
export const base = async () => `/k/${await key()}`;

/** Кому принадлежит ссылка. Без кук: кабинет открывается и там, где браузер их блокирует. */
export const currentUser = cache(async (): Promise<User | null> => {
  const k = await key();
  if (!k) return null;
  const [p] = await (await getDb()).asOwner((t) => t.q(
    `select p.user_id, p.display_name, p.role, (select slug from portal.characters where owner_user_id = p.user_id order by sort limit 1) as slug
     from portal.links l join portal.profiles p using (user_id) where l.key = $1 and p.role <> 'off'`, [k]));
  return p ? { id: p.user_id, name: p.display_name || "Без имени", role: p.role, slug: p.slug } : null;
});

export async function requireMember(): Promise<User> {
  const user = await currentUser();
  if (!user || user.role === "screen") notFound();
  return user;
}

/** Экран для телевизора (и Мастер, чтобы проверить, как это выглядит). */
export async function requireScreen(): Promise<User> {
  const user = await currentUser();
  if (!user || (user.role !== "screen" && user.role !== "gm")) notFound();
  return user;
}

export async function requireGm(): Promise<User> {
  const user = await requireMember();
  if (user.role !== "gm") notFound();
  return user;
}

/** Запрос от имени владельца ссылки. Чужое отсекает сама база. */
export async function query<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  const user = await requireMember();
  return (await getDb()).asUser(user.id, fn);
}
