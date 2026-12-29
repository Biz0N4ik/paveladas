"use client";
import { useState, type ReactNode } from "react";

/** Переключатель правой части карточки: бой (особенности, атаки, заклинания) и характер для отыгрыша. */
export function CreatureTabs({ fight, character }: { fight: ReactNode; character: ReactNode }) {
  const [tab, setTab] = useState<"fight" | "character">("fight");
  const tabCls = (on: boolean) => `creature-tab${on ? " creature-tab-on" : ""}`;
  return <>
    <div className="creature-tabs" role="tablist" aria-label="Разделы карточки">
      <button type="button" role="tab" aria-selected={tab === "fight"} className={tabCls(tab === "fight")} onClick={() => setTab("fight")}>Бой</button>
      <button type="button" role="tab" title="Характер и отыгрыш" aria-selected={tab === "character"} className={tabCls(tab === "character")} onClick={() => setTab("character")}>Характер</button>
    </div>
    <div role="tabpanel" hidden={tab !== "fight"}>{fight}</div>
    <div role="tabpanel" hidden={tab !== "character"}>{character}</div>
  </>;
}
