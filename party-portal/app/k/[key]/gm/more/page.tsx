import Link, { A } from "@/components/link";
const LINKS = [["/gm/battle", "Бой", "Поля, фишки и цели атак"], ["/gm/creatures", "Существа", "Противники и NPC: создание, правка и выход на стол"], ["/party", "Партия", "Что видят игроки, и общая добыча"], ["/gm/people", "Доступ", "Личные ссылки игроков и что они видят"], ["/gm/history", "История изменений", "Кто, что и когда поменял, откат ошибок"], ["/gm/settings", "Настройки кампании", "Дата игры, повышение уровней, домашние правила"]];
export default function More() {
  return <><h1 className="page-title">Ещё</h1><section className="sheet"><ul className="menu">{LINKS.map(([href, l, d]) => <li key={href}><Link href={href}><strong>{l}</strong><span className="soft">{d}</span></Link></li>)}
    <li><A href="/gm-export?format=campaign" download><strong>Файл для переноса на новый сайт (.campaign)</strong><span className="soft">Вся кампания с картинками и тайнами — загрузите его на новом сайте по ссылке Мастера</span></A></li>
    <li><A href="/gm-export" download><strong>Скачать резервную копию (JSON)</strong><span className="soft">Таблицы базы для просмотра; для загрузки на новый сайт сначала сконвертируйте в .campaign</span></A></li></ul></section></>;
}
