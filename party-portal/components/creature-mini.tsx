import Link from "@/components/link";
import { Portrait } from "@/components/ui";
import type { Creature } from "@/lib/creatures";

/**
 * Минимальная карточка существа на главной Мастера: портрет, имя, вид и две цифры (КД, хиты).
 * Вся карточка — ссылка на полную карточку существа, где характеристики, бой и проверки.
 */
export function CreatureMini({ c, href }: { c: Creature; href: string }) {
  return <Link className="creature-mini" href={href} aria-label={`Открыть карточку: ${c.name}`}>
    <Portrait media={c.media_id} name={c.name} size="s" />
    <span className="creature-mini-body"><strong>{c.name}</strong><small>{c.kind}</small></span>
    <span className="creature-mini-stats">
      {c.ac !== null && <span>КД {c.ac}</span>}
      {c.hp && <span>Хиты {c.hp.cur}/{c.hp.max}</span>}
    </span>
  </Link>;
}
