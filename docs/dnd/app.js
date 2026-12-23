// Кабинет партии без сервера. Данные лежат рядом в зашифрованном виде (AES-GCM),
// ключ есть только в личной ссылке после знака # и на сервер не уходит.
// Счётчики хранятся в браузере игрока. Файлы d/*.bin и style.css собирает party-portal/scripts/pages.ts.
const enc = new TextEncoder(), dec = new TextDecoder();
const sha = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const fileId = async (key, name) => hex((await sha(`file:${key}:${name}`)).slice(0, 16));
const aes = async (key) => crypto.subtle.importKey("raw", await sha(`aes:${key}`), "AES-GCM", false, ["decrypt"]);
async function load(key, name) {
  const res = await fetch(`d/${await fileId(key, name)}.bin`, { cache: "no-cache" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(res.status);
  const b = new Uint8Array(await res.arrayBuffer());
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, await aes(key), b.slice(12));
}
const loadJson = async (key) => { const b = await load(key, "data"); return b && JSON.parse(dec.decode(b)); };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const RECHARGE = { short: "после короткого отдыха", long: "после продолжительного отдыха", manual: "восстанавливает Мастер" };
const CONDITIONS = { blinded: "Ослеплён", charmed: "Очарован", deafened: "Оглохший", frightened: "Испуган", grappled: "Схвачен", incapacitated: "Недееспособен", invisible: "Невидим", paralyzed: "Парализован", petrified: "Окаменел", poisoned: "Отравлен", prone: "Сбит с ног", restrained: "Опутан", stunned: "Ошеломлён", unconscious: "Без сознания", exhaustion: "Истощение" };
const COINS = { pp: "Платина", gp: "Золото", ep: "Электрум", sp: "Серебро", cp: "Медь" };
const signed = (n) => (n >= 0 ? `+${n}` : `−${-n}`);
const hits = (n) => (n % 10 === 1 && n % 100 !== 11 ? "хит" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? "хита" : "хитов");
const day = (d) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d));

// ───────── Простой Markdown: HTML не выполняется ─────────
const inline = (s) => esc(s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\p{L}])\*([^*\s][^*]*)\*(?!\*)/gu, "$1<em>$2</em>");
function md(text) {
  const out = []; let list = [], ordered = false, para = [], table = [], quote = false;
  const flush = () => {
    const L = ordered ? "ol" : "ul", P = quote ? "blockquote" : "p";
    if (list.length) out.push(`<${L}>${list.map((x) => `<li>${inline(x)}</li>`).join("")}</${L}>`);
    if (para.length) out.push(`<${P}>${para.map(inline).join("<br>")}</${P}>`);
    if (table.length) out.push(`<div class="table-wrap"><table><tbody>${table.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`);
    list = []; para = []; table = [];
  };
  for (const raw of String(text).replace(/<!--[\s\S]*?-->/g, "").split("\n")) {
    const q = /^>\s?/.test(raw), line = raw.replace(/^>\s?/, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").trimEnd();
    if (q !== quote) { flush(); quote = q; }
    const h = /^(#{1,6})\s+(.*)/.exec(line), li = /^\s*([-*•]|\d+[.)])\s+(.*)/.exec(line);
    if (h) { flush(); const t = h[1].length < 3 ? "h3" : "h4"; out.push(`<${t}>${inline(h[2])}</${t}>`); }
    else if (line.startsWith("|")) { if (list.length || para.length) flush(); if (!/^[\s|:-]+$/.test(line)) table.push(line.replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim())); }
    else if (li) { const o = /\d/.test(li[1]); if (para.length || table.length || (list.length && o !== ordered)) flush(); ordered = o; list.push(li[2]); }
    else if (!line.trim() || /^\s*(-{3,}|\*{3,})$/.test(line)) flush();
    else { if (list.length || table.length) flush(); para.push(line); }
  }
  flush(); return `<div class="prose">${out.join("")}</div>`;
}

// ───────── Состояние героя в этом браузере ─────────
// Значение, которое меняет игрок, хранится вместе с исходным: если Мастер обновил лист, действует новое.
const heroes = new Map(); // slug -> { key, d: лист, s: состояние }
const storeKey = (h) => `dnd:${h.id}`;
const blank = () => ({ hp: null, temp: 0, ds: [0, 0], hd: 0, used: {}, qty: {}, coin: {}, cond: {}, extra: [], note: "", log: [] });
let broken = false;
function read(h) { try { return { ...blank(), ...JSON.parse(localStorage.getItem(storeKey(h)) ?? "{}") }; } catch { return blank(); } }
function save(h, what) {
  if (what) h.s.log = [{ t: Date.now(), what }, ...h.s.log].slice(0, 100);
  try { localStorage.setItem(storeKey(h), JSON.stringify(h.s)); broken = false; } catch { broken = true; }
}
const own = (saved, base) => (saved && saved.b === base ? saved.v : base);
const view = (h) => {
  const { d, s } = h;
  return {
    hp: Math.min(d.hp, own(s.hp, d.hp)), temp: s.temp, dice: Math.max(0, d.level - s.hd),
    used: (r) => Math.min(r.max, s.used[r.name] ?? 0), qty: (i) => own(s.qty[i.name], i.qty), coin: (k) => own(s.coin[k], d.coins[k] ?? 0),
  };
};
const setHp = (h, v) => { h.s.hp = { v, b: h.d.hp }; if (v > 0) h.s.ds = [0, 0]; };

const ACT = {
  hp(h, a, el) {
    const v = view(h), n = num(el.closest(".hp").querySelector("[data-f=amount]").value) || 1;
    if (a === "heal") setHp(h, Math.min(h.d.hp, v.hp + n));
    else { const soak = Math.min(v.temp, n); h.s.temp = v.temp - soak; setHp(h, Math.max(0, v.hp - n + soak)); }
    save(h, `${a === "heal" ? "Лечение" : "Урон"} ${n}: хиты ${v.hp} → ${view(h).hp}`);
  },
  temp(h, _, el) { const n = num(el.closest(".hp").querySelector("[data-f=amount]").value); h.s.temp = n; save(h, `Временные хиты: ${n}`); },
  death(h, a) { const [k, n] = a.split(":").map(Number); h.s.ds[k] = h.s.ds[k] === n ? n - 1 : n; save(h); },
  pay(h, a) {
    const c = h.d.rules.flatMap((r) => r.costs).find((x) => x.name === a), v = view(h);
    if (v.hp < c.hp) return say(`Не хватает текущих хитов: нужно ${c.hp}`);
    setHp(h, v.hp - c.hp); save(h, `${a}: заплачено ${c.hp} ${hits(c.hp)}`);
  },
  spend(h, a) { const r = h.d.resources.find((x) => x.name === a); h.s.used[a] = Math.min(r.max, view(h).used(r) + 1); save(h, `Потрачено: ${a}`); },
  back(h, a) { const r = h.d.resources.find((x) => x.name === a); h.s.used[a] = Math.max(0, view(h).used(r) - 1); save(h, `Возвращено: ${a}`); },
  qty(h, a) {
    const step = a[0] === "+" ? 1 : -1, name = a.slice(1), i = h.d.items.find((x) => x.name === name), v = Math.max(0, view(h).qty(i) + step);
    h.s.qty[name] = { v, b: i.qty }; save(h, `${name}: ${v}`);
  },
  cond(h, a) {
    const [k, to] = a.split(":"); if (to === "0") delete h.s.cond[k]; else h.s.cond[k] = Number(to);
    save(h, `${to === "0" ? "Снято" : "Состояние"}: ${CONDITIONS[k]}${k === "exhaustion" && to !== "0" ? ` ${to}` : ""}`);
  },
  pick() { ui.pick = !ui.pick; },
  coins(h, _, el) {
    const parts = [];
    for (const i of el.closest("form").querySelectorAll("[data-coin]")) { const k = i.dataset.coin, v = num(i.value); if (v !== view(h).coin(k)) { h.s.coin[k] = { v, b: h.d.coins[k] ?? 0 }; parts.push(`${COINS[k].toLowerCase()} ${v}`); } }
    if (parts.length) save(h, `Монеты: ${parts.join(", ")}`); ui.coins = false;
  },
  editcoins() { ui.coins = !ui.coins; },
  add(h, _, el) {
    const f = el.closest("form"), name = f.querySelector("[data-f=name]").value.trim(); if (!name) return say("Напишите название");
    h.s.extra.push({ name, qty: Math.max(1, num(f.querySelector("[data-f=count]").value) || 1) }); save(h, `Получено: ${name}`);
  },
  extra(h, a) { const i = h.s.extra[Number(a.slice(1))]; i.qty += a[0] === "+" ? 1 : -1; save(h, `${i.name}: ${i.qty}`); if (i.qty <= 0) h.s.extra = h.s.extra.filter((x) => x !== i); },
  short(h, _, el) {
    const f = el.closest("form"), n = num(f.querySelector("[data-f=dice]").value), sum = num(f.querySelector("[data-f=rolled]").value), v = view(h), d = h.d;
    if (n && (sum < n || sum > n * d.die)) return say(`Сумма ${n}к${d.die} должна быть от ${n} до ${n * d.die}`);
    if (n) { h.s.hd += n; setHp(h, Math.min(d.hp, v.hp + Math.max(0, sum + n * d.con))); }
    for (const r of d.resources) if (r.recharge === "short") h.s.used[r.name] = 0;
    save(h, `Короткий отдых: хиты ${v.hp} → ${view(h).hp}`);
  },
  long(h) {
    if (!view(h).hp) return say("При 0 хитов продолжительный отдых не помогает: сначала нужен хотя бы 1");
    setHp(h, h.d.hp); h.s.temp = 0; h.s.hd = Math.max(0, h.s.hd - Math.max(1, Math.floor(h.d.level / 2)));
    for (const r of h.d.resources) if (r.recharge !== "manual") h.s.used[r.name] = 0;
    if (h.s.cond.exhaustion) { h.s.cond.exhaustion--; if (!h.s.cond.exhaustion) delete h.s.cond.exhaustion; }
    save(h, "Продолжительный отдых");
  },
  reset(h) { const note = h.s.note; h.s = { ...blank(), note }; save(h, "Лист сброшен к исходному"); },
  async summary(h) { await copy(summary(h)); say("Сводка скопирована: отправьте её Мастеру", true); },
  async copy(_, a) { await copy(a); say("Ссылка скопирована", true); },
};
const num = (s) => Math.min(9999999, parseInt(String(s).replace(/\D/g, ""), 10) || 0);
async function copy(text) {
  try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
}
function summary(h) {
  const v = view(h), { d, s } = h, extra = s.extra.map((i) => `${i.name} ×${i.qty}`), changed = d.items.filter((i) => v.qty(i) !== i.qty).map((i) => `${i.name}: ${v.qty(i)} (было ${i.qty})`);
  return [`${d.name}, ${d.level}-й уровень`, `Хиты ${v.hp}/${d.hp}${v.temp ? `, временные ${v.temp}` : ""}`, ...d.resources.map((r) => `${r.name}: ${r.max - v.used(r)} из ${r.max}`),
    `Монеты: ${Object.keys(COINS).filter((k) => v.coin(k) || k === "gp").map((k) => `${COINS[k].toLowerCase()} ${v.coin(k)}`).join(", ")}`,
    Object.keys(s.cond).length && `Состояния: ${Object.keys(s.cond).map((k) => CONDITIONS[k]).join(", ")}`, changed.length && `Изменилось: ${changed.join(", ")}`, extra.length && `Получено: ${extra.join(", ")}`].filter(Boolean).join("\n");
}

// ───────── Экран ─────────
const ui = { pick: false, coins: false, open: new Set() };
let me = null; // { key, gm, name, title, next, heroes: [slug] }
const btn = (act, arg, label, cls = "", more = "") => `<button type="button" class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}" ${more}>${esc(label)}</button>`;
const block = (title, body) => `<div class="block"><h2>${esc(title)}</h2>${body}</div>`;
const fold = (k, title, body, more = "") => `<details class="fold" data-k="${esc(k)}"${ui.open.has(k) ? " open" : ""}><summary>${esc(title)}${more}</summary>${md(body || "Описание не внесено")}</details>`;
const open = (ok) => (ok === false ? '<span class="tag tag-open">Не подтверждено</span>' : "");
const pic = (h, id, cls, alt = "") => `<img class="${cls}" data-img="${id}" data-key="${h.key}" alt="${esc(alt)}">`;
const face = (h, id, name, size) => `<span class="portrait portrait-${size}">${id ? pic(h, id, "", `Портрет: ${name}`) : `<span aria-hidden="true">${esc(name.trim()[0])}</span>`}</span>`;
const vital = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;

function hpPanel(h, compact) {
  const v = view(h), max = h.d.hp, tone = v.hp === 0 ? "down" : v.hp * 2 <= max ? "low" : "ok", [ok, bad] = h.s.ds;
  const row = (l, k, n) => `<div class="deaths-row"><span>${l}</span>${[1, 2, 3].map((i) => `<button type="button" class="pip${i <= n ? " pip-on" : ""}" aria-pressed="${i <= n}" aria-label="${l}: ${i}" data-act="death" data-arg="${k}:${i}"></button>`).join("")}</div>`;
  return `<div class="hp hp-${tone}${compact ? " hp-compact" : ""}"><div class="hp-top"><p class="hp-num" aria-live="polite">${v.hp}<small> / ${max} хитов</small></p>${v.temp ? `<p class="hp-temp">+${v.temp}<small> врем.</small></p>` : ""}${tone === "ok" ? "" : `<p class="hp-word">${tone === "down" ? "Без сознания" : "Меньше половины"}</p>`}</div>
    <div class="hp-bar" aria-hidden="true"><i data-w="${(v.hp / max) * 100}"></i>${v.temp ? `<b data-w="${Math.min(100, (v.temp / max) * 100)}"></b>` : ""}</div>
    <div class="hp-ctl">${btn("hp", "hit", "Урон 1", "btn-hit")}<input inputmode="numeric" data-f="amount" aria-label="Сколько хитов" placeholder="число" maxlength="3">${btn("hp", "heal", "Лечение 1", "btn-heal")}</div>
    ${compact ? "" : `<div class="hp-more hp-more-1">${btn("temp", "", v.temp ? "Убрать временные" : "Временные хиты", "btn-ghost", v.temp ? "" : "disabled")}</div>`}
    ${v.hp === 0 ? `<div class="deaths"><strong>${bad >= 3 ? "Три провала" : ok >= 3 ? "Состояние стабильно" : "Спасброски от смерти"}</strong>${row("Успехи", 0, ok)}${row("Провалы", 1, bad)}</div>` : ""}</div>`;
}
function conds(h, pick = true) {
  const on = h.s.cond, ex = on.exhaustion ?? 0;
  return `<div class="conds"><div class="chips">${Object.entries(on).map(([k, l]) => `<button type="button" class="chip chip-on" data-act="cond" data-arg="${k}:0" aria-label="Снять: ${CONDITIONS[k]}">${CONDITIONS[k]}${k === "exhaustion" ? ` ${l}` : ""} ×</button>`).join("") || '<span class="soft">Состояний нет</span>'}
    ${pick ? `<button type="button" class="chip" data-act="pick" aria-expanded="${ui.pick}">${ui.pick ? "Готово" : "Добавить"}</button>` : ""}</div>
    ${pick && ui.pick ? `<div class="chips chips-pick">${Object.entries(CONDITIONS).filter(([k]) => k !== "exhaustion" && !on[k]).map(([k, l]) => `<button type="button" class="chip" data-act="cond" data-arg="${k}:1">${l}</button>`).join("")}${ex < 6 ? `<button type="button" class="chip" data-act="cond" data-arg="exhaustion:${ex + 1}">Истощение ${ex + 1}</button>` : ""}</div>` : ""}</div>`;
}
const resources = (h, list) => `<ul class="plain">${list.map((r) => { const left = r.max - view(h).used(r); return `<li class="res"><div class="res-head"><strong>${esc(r.name)}</strong><span>${left} из ${r.max}</span></div><div class="pips" aria-hidden="true">${Array.from({ length: r.max }, (_, i) => `<i class="pip${i < left ? " pip-on" : ""}"></i>`).join("")}</div><small class="soft">Восстановление: ${RECHARGE[r.recharge]}</small><div class="row res-btns">${btn("spend", r.name, "Потратить", "btn-main", left ? "" : "disabled")}${btn("back", r.name, "Вернуть", "", left < r.max ? "" : "disabled")}</div></li>`; }).join("")}</ul>`;

const TABS = { fight: "Бой", skills: "Навыки", items: "Вещи", magic: "Магия", about: "Герой", log: "Правки" };
const facts = (rows) => `<dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v ? esc(v) : '<span class="unset">не указано</span>'}</dd>`).join("")}</dl>`;
const skillRow = (r) => `<li class="${r.on ? "skill-on" : ""}"><i class="mark${r.on ? ` mark-${r.on}` : ""}" aria-hidden="true"></i><span>${esc(r.name)}${r.hint ? ` <small class="soft">${r.hint}</small>` : ""}</span><b>${signed(r.v)}</b></li>`;
const PAGE = {
  fight: (h) => { const d = h.d, v = view(h); return `${hpPanel(h)}<dl class="vitals">${vital("КД", d.ac)}${vital("Инициатива", signed(d.init))}${vital("Скорость", `${d.speed}<small> фт</small>`)}${vital("Мастерство", signed(d.prof))}${vital("Пасс. внимательность", d.passive[0][1])}</dl>
    <div class="hero-state">${conds(h)}</div>${nextGame("recap")}
    ${block("Атаки", `<ul class="plain">${d.attacks.map((a) => `<li class="attack"><div><strong>${esc(a.name)}</strong>${open(a.confirmed)}${a.notes ? `<small class="soft">${esc(a.notes)}</small>` : ""}</div><span><b>${esc(a.to_hit ?? "?")}</b><small>попадание</small></span><span><b>${esc(a.damage ?? "?")}</b><small>урон</small></span></li>`).join("")}</ul>`)}
    ${pools(h, "pool", "Ресурсы")}${pools(h, "slot", "Ячейки заклинаний")}
    ${block("Умения", d.features.map((f) => fold(`f:${f.name}`, f.name, f.body, open(f.confirmed))).join(""))}
    ${d.rules.length ? block("Домашние правила", d.rules.map((r) => fold(`r:${r.title}`, r.title, r.body) + (r.costs.length ? `<div class="pay">${r.costs.map((c) => btn("pay", c.name, `${c.name}: ${c.hp} ${hits(c.hp)}`, "", `data-sure="Списать ${c.hp}?"`)).join("")}</div>` : "")).join("")) : ""}
    ${block("Отдых", `<div class="rest"><form class="rest-short"><h3>Короткий отдых</h3><p class="soft">Костей хитов: ${v.dice}, к${d.die}. Телосложение прибавится само.</p><div class="row"><label class="field"><span>Потратить костей</span><select data-f="dice">${Array.from({ length: v.dice + 1 }, (_, i) => `<option>${i}</option>`).join("")}</select></label><label class="field"><span>Выпало в сумме</span><input data-f="rolled" inputmode="numeric"></label></div>${btn("short", "", "Отдохнуть 1 час")}</form>
      <div><h3>Продолжительный отдых</h3><p class="soft">Все хиты, ячейки и половина костей хитов. Временные хиты сгорают.</p>${btn("long", "", "Отдохнуть 8 часов", "", 'data-sure="Точно отдохнуть?"')}</div></div>`)}`; },
  skills: (h) => { const d = h.d; return block("Характеристики", `<div class="stats">${d.stats.map((s) => `<div class="stat"><span>${s.name}</span><b>${signed(s.mod)}</b><small>${s.v}</small></div>`).join("")}</div>`) + block("Спасброски", `<ul class="skills">${d.saves.map(skillRow).join("")}</ul>`) + block("Навыки", `<ul class="skills">${d.skills.map(skillRow).join("")}</ul>`) + block("Пассивные проверки", facts(d.passive.map(([k, v]) => [k, String(v)]))) + block("Языки и владения", facts([["Языки", d.languages], ["Владения", d.proficiencies]])); },
  items: (h) => { const d = h.d, v = view(h), keys = Object.keys(COINS);
    const coins = ui.coins ? `<form class="form"><div class="grid-form grid-tight">${keys.map((k) => `<label class="field"><span>${COINS[k]}</span><input inputmode="numeric" data-coin="${k}" value="${v.coin(k)}"></label>`).join("")}</div><div class="form-end">${btn("coins", "", "Сохранить", "btn-main")}${btn("editcoins", "", "Отмена")}</div></form>`
      : `<dl class="coins">${keys.filter((k) => v.coin(k) || k === "gp").map((k) => `<div class="coin coin-${k}"><dt>${COINS[k]}</dt><dd>${v.coin(k)}</dd></div>`).join("")}</dl><button type="button" class="link" data-act="editcoins">Изменить монеты</button>`;
    const pm = (act, a) => `<div class="pm">${btn(act, `-${a}`, "−", "", 'aria-label="Меньше"')}${btn(act, `+${a}`, "+", "", 'aria-label="Больше"')}</div>`;
    return block("Монеты", coins) + block("Снаряжение", `<ul class="plain">${d.items.map((i) => { const q = v.qty(i); return `<li class="item${q ? "" : " item-out"}"><div><strong>${esc(i.name)}</strong>${i.consumable || q !== 1 ? `<span class="qty">×${q}</span>` : ""}${i.equipped ? '<span class="tag tag-party">Экипировано</span>' : ""}${open(i.confirmed)}${i.body ? md(i.body) : ""}${i.img ? pic(h, i.img, "scene") : ""}</div>${i.consumable ? pm("qty", i.name) : ""}</li>`; }).join("")}${h.s.extra.map((i, n) => `<li class="item"><div><strong>${esc(i.name)}</strong><span class="qty">×${i.qty}</span></div>${pm("extra", n)}</li>`).join("")}</ul>`)
      + block("Получили вещь?", `<form class="form"><div class="grid-form"><label class="field"><span>Название</span><input data-f="name" maxlength="80"></label><label class="field"><span>Количество</span><input data-f="count" inputmode="numeric" value="1"></label></div><div class="form-end">${btn("add", "", "Добавить", "btn-main")}</div></form>`); },
  magic: (h) => { const d = h.d, m = d.magic; return (m ? `<dl class="vitals vitals-3">${vital("Характеристика", m[0])}${vital("Атака", signed(m[1]))}${vital("Сложность спасброска", 8 + m[1])}</dl>` : "") + pools(h, "slot", "Ячейки") + [...new Set(d.spells.map((s) => s.level))].sort().map((l) => block(l ? `${l}-й круг` : "Заговоры", d.spells.filter((s) => s.level === l).map((s) => fold(`s:${s.name}`, s.name, s.body, open(s.confirmed))).join(""))).join(""); },
  about: (h) => { const d = h.d; return `${d.art ? pic(h, d.art, "scene", `Портрет в полный рост: ${d.name}`) : ""}${block("О герое", facts([["Возраст", d.age], ["Предыстория", d.background]]) + [["Внешность", d.appearance], ["Биография", d.backstory], ["Цели", d.goals], ["Планы развития", d.plans]].map(([l, v]) => `<div class="about"><h3>${l}</h3>${v ? md(v) : '<span class="unset">не указано</span>'}</div>`).join(""))}
    ${d.handout ? block("Ваша памятка", md(d.handout)) : ""}${block("Мои заметки", `<label class="field"><span class="soft">Сохраняются сами, только в этом браузере</span><textarea data-f="note" rows="6">${esc(h.s.note)}</textarea></label>`)}`; },
  log: (h) => block("Сводка для Мастера", `<p>Мастер не видит ваши счётчики. После игры отправьте ему сводку: хиты, ресурсы, монеты и новые вещи.</p><div class="form-end after">${btn("summary", "", "Скопировать сводку", "btn-main")}</div>`) + block("Последние изменения", h.s.log.length ? `<ul class="log">${h.s.log.map((l) => `<li><span class="soft">${new Date(l.t).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span> ${esc(l.what)}</li>`).join("")}</ul><div class="form-end after">${btn("reset", "", "Вернуть исходный лист", "btn-quiet", 'data-sure="Стереть все изменения?"')}</div>` : '<p class="empty">Пока ничего не менялось.</p>'),
};
const pools = (h, kind, title) => { const l = h.d.resources.filter((r) => r.kind === kind); return l.length ? block(title, resources(h, l)) : ""; };
const nextGame = (cls) => (me.next && me.next >= new Date().toLocaleDateString("sv-SE") ? `<p class="${cls}"><strong>Ближайшая игра:</strong> ${day(me.next)}</p>` : "");
const heroPage = (h, base, tab) => { const d = h.d, tabs = Object.keys(TABS).filter((k) => k !== "magic" || d.spells.length); if (!tabs.includes(tab)) tab = "fight";
  return `<article class="sheet hero"><header class="hero-head">${face(h, d.face, d.name, "m")}<div><h1>${esc(d.name)}</h1><p>${esc([d.class, `${d.level}-й уровень`, d.subclass].filter(Boolean).join(", "))}</p><p class="soft">${esc([d.species, d.background].filter(Boolean).join(", "))}</p></div></header>
    <nav class="tabs" aria-label="Разделы листа">${tabs.map((k) => `<a href="${base}/hero/${k}"${k === tab ? ' aria-current="page"' : ""}>${TABS[k]}</a>`).join("")}</nav>${PAGE[tab](h)}</article>`; };

const STORY = { journal: "Сессии", quests: "Задания", npcs: "NPC", world: "Мир", comic: "Комикс" }, KIND = { event: "Событие", clue: "Зацепка", place: "Место" };
function storyPage(h, base, tab) {
  if (!STORY[tab]) tab = "journal"; const d = h.d, tag = '<span class="tag tag-open">Только вы и Мастер</span>', none = '<p class="empty">Мастер ещё ничего сюда не добавил.</p>';
  const tale = (l) => (l.length ? `<ol class="tale">${l.map((e) => `<li><span class="tale-no">•</span><div><h2>${esc(e.title)}</h2><p class="soft">${KIND[e.kind] ?? ""} ${e.own ? tag : ""}</p>${e.img ? pic(h, e.img, "scene") : ""}${e.summary ? `<p class="lead">${esc(e.summary)}</p>` : ""}${e.body ? md(e.body) : ""}</div></li>`).join("")}</ol>` : none);
  const body = { journal: () => tale(d.entries.filter((e) => ["session", "event"].includes(e.kind))), world: () => tale(d.entries.filter((e) => ["clue", "place"].includes(e.kind))),
    quests: () => (d.quests.length ? `<ul class="plain">${d.quests.map((q) => `<li><strong>${esc(q.title)}</strong> ${q.own ? tag : ""}${q.body ? md(q.body) : ""}</li>`).join("")}</ul>` : none),
    npcs: () => (d.npcs.length ? `<ul class="roster">${d.npcs.map((n) => `<li>${face(h, n.img, n.name, "m")}<div><strong>${esc(n.name)}</strong> ${n.own ? tag : ""}<p class="soft">${esc([n.role, n.place].filter(Boolean).join(", "))}</p>${n.body ? md(n.body) : ""}</div></li>`).join("")}</ul>` : none),
    comic: () => '<div class="soon"><h2>Комикс в разработке</h2><p>Здесь появится комикс о приключениях партии.</p></div>' }[tab]();
  return `<h1 class="page-title">Хроника</h1>${nextGame("under")}<nav class="tabs tabs-dark" aria-label="Разделы хроники">${Object.entries(STORY).map(([k, l]) => `<a href="${base}/story/${k}"${k === tab ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav><section class="sheet">${body}</section>`;
}
const tablePage = (base) => `<h1 class="page-title">Стол Мастера</h1>${nextGame("under")}<p class="notice">Счётчики здесь только ваши: игроки их не видят, и вы не видите их счётчики.</p><div class="table-grid">${[...heroes.values()].map((h) => `<section class="sheet mini" data-hero="${h.d.slug}"><header>${face(h, h.d.face, h.d.name, "s")}<div><h2><a href="${base}/${h.d.slug}/hero">${esc(h.d.name)}</a></h2><p class="soft">${esc(h.d.class)}, ${h.d.level}-й уровень</p></div></header>${hpPanel(h, true)}<dl class="vitals vitals-3">${vital("КД", h.d.ac)}${vital("Инициатива", signed(h.d.init))}${vital("Пасс. вним.", h.d.passive[0][1])}</dl>${conds(h, false)}</section>`).join("")}</div>`;
const linksPage = () => `<h1 class="page-title">Личные ссылки</h1><section class="sheet"><p class="soft">Отправьте каждому его ссылку. Пароль не нужен: кто открыл ссылку, тот и видит лист. Свою ссылку никому не давайте.</p><ul class="plain">${[...heroes.values()].map((h) => { const u = `${location.origin}${location.pathname}#${h.key}`; return `<li><strong>${esc(h.player)}</strong> <span class="soft">${esc(h.d.name)}</span><div class="copy"><input readonly value="${esc(u)}" aria-label="Ссылка: ${esc(h.player)}">${btn("copy", u, "Скопировать")}</div></li>`; }).join("")}</ul></section>`;

let current = null, urls = new Map(), message = "", timer = 0, lastPath = "";
function say(text, ok) { message = `<p class="toast${ok ? "" : " toast-bad"}" role="status">${esc(text)}</p>`; clearTimeout(timer); timer = setTimeout(() => { message = ""; document.querySelector(".toast")?.remove(); }, 3500); }
const gate = (h, p, again) => { document.body.innerHTML = `<main class="gate"><section class="sheet"><h1>${h}</h1><p>${p}</p>${again ? '<button type="button" class="btn btn-main" data-act="retry">Попробовать ещё раз</button>' : ""}</section></main>`; };

function render() {
  const [key, ...rest] = location.hash.slice(1).split("/"), root = `#${key}`; let slug, page, tab;
  if (me.gm) { if (heroes.has(rest[0])) [slug, page = "hero", tab] = rest; else page = rest[0] === "links" ? "links" : "table"; } else { [page = "hero", tab] = rest; slug = me.heroes[0]; }
  current = slug ? heroes.get(slug) : null; const base = me.gm && slug ? `${root}/${slug}` : root;
  const nav = me.gm ? [[root, "Стол", page === "table"], ...(slug ? [[`${base}/hero`, "Герой", page === "hero"], [`${base}/story`, "Хроника", page === "story"]] : []), [`${root}/links`, "Ссылки", page === "links"]]
    : [[`${root}/hero`, "Мой герой", page !== "story"], [`${root}/story`, "Хроника", page === "story"]];
  const path = location.hash, fresh = path !== lastPath;
  if (fresh) { ui.pick = ui.coins = false; ui.open.clear(); }
  document.body.innerHTML = `<header class="top"><a class="brand" href="${root}">${esc(me.title)}</a><nav class="nav" aria-label="Разделы">${nav.map(([u, l, on]) => `<a href="${u}"${on ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav></header>
    <main class="page">${broken ? '<p class="notice">Браузер не разрешает сохранять изменения. Откройте ссылку в обычном окне, не в приватном.</p>' : ""}${page === "table" ? tablePage(root) : page === "links" ? linksPage() : page === "story" ? storyPage(current, base, tab) : heroPage(current, base, tab)}</main>${message}`;
  for (const el of document.querySelectorAll("[data-w]")) el.style.width = `${el.dataset.w}%`; // инлайновые стили запрещены политикой страницы
  for (const el of document.querySelectorAll("[data-img]")) picture(el);
  if (fresh) { if (lastPath.split("/")[1] !== path.split("/")[1] || !path.includes("/hero/")) scrollTo(0, 0); lastPath = path; }
}
async function picture(el) {
  const { img, key } = el.dataset;
  if (!urls.has(img)) urls.set(img, load(key, img).then((b) => URL.createObjectURL(new Blob([b], { type: "image/webp" }))).catch(() => { urls.delete(img); return ""; }));
  const u = await urls.get(img); if (u) el.src = u;
}

async function start() {
  const key = location.hash.slice(1).split("/")[0]; me = null; heroes.clear(); lastPath = "";
  if (!/^[\w-]{22}$/.test(key)) return gate("Нужна личная ссылка", "Кабинет открывается только по ссылке, которую прислал Мастер. Проверьте, что она скопирована целиком.");
  try {
    const d = await loadJson(key); if (!d) return gate("Ссылка не открывается", "Проверьте, что адрес скопирован целиком. Если не поможет, попросите у Мастера новую ссылку.");
    const add = async (k, data, player) => { const h = { key: k, d: data, player, id: (await fileId(k, "state")).slice(0, 16) }; h.s = read(h); heroes.set(data.slug, h); };
    if (d.gm) for (const [k, x] of await Promise.all(d.players.map(async (p) => [p, await loadJson(p.key)]))) await add(k.key, x.hero, k.player); else await add(key, d.hero);
    me = { key, gm: d.gm, title: d.title, next: d.next, heroes: [...heroes.keys()] };
    navigator.storage?.persist?.().catch(() => {}); render();
  } catch (e) { console.error(e); gate("Не получилось загрузить", "Проверьте интернет и попробуйте ещё раз.", true); }
}

document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-act]"); if (!el) return;
  if (el.dataset.act === "retry") return start();
  if (el.dataset.sure && !el.dataset.armed) { el.dataset.armed = 1; el.dataset.label = el.textContent; el.textContent = el.dataset.sure; setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.textContent = el.dataset.label; } }, 4000); return; }
  const h = heroes.get(el.closest("[data-hero]")?.dataset.hero) ?? current, { act, arg } = el.dataset;
  message = ""; await ACT[act](h, arg, el); render();
  [...document.querySelectorAll(`[data-act="${act}"]`)].find((x) => x.dataset.arg === arg && (x.closest("[data-hero]")?.dataset.hero ?? "") === (el.closest("[data-hero]")?.dataset.hero ?? ""))?.focus({ preventScroll: true });
});
document.addEventListener("submit", (e) => e.preventDefault());
document.addEventListener("keydown", (e) => { const f = e.key === "Enter" && e.target.tagName === "INPUT" && e.target.closest("form"); if (f) { e.preventDefault(); f.querySelector(".btn-main, .btn").click(); } });
document.addEventListener("input", (e) => {
  const f = e.target.dataset.f;
  if (f === "amount") { const n = num(e.target.value), box = e.target.closest(".hp"), t = box.querySelector("[data-act=temp]"); e.target.value = n || ""; box.querySelector("[data-arg=hit]").textContent = `Урон ${n || 1}`; box.querySelector("[data-arg=heal]").textContent = `Лечение ${n || 1}`; if (t) { t.textContent = n ? `Временные: ${n}` : view(current).temp ? "Убрать временные" : "Временные хиты"; t.disabled = !n && !view(current).temp; } }
  if (f === "note") { current.s.note = e.target.value; save(current); }
});
document.addEventListener("toggle", (e) => { const k = e.target.dataset?.k; if (k) ui.open[e.target.open ? "add" : "delete"](k); }, true);
addEventListener("hashchange", () => (me && location.hash.slice(1).split("/")[0] === me.key ? render() : start()));
addEventListener("storage", () => { if (me) { for (const h of heroes.values()) h.s = read(h); render(); } });
start();
