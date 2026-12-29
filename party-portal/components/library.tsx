import type { ReactNode } from "react";
import { Portrait } from "@/components/ui";

/** Строка библиотеки существ: имя, на столе ли сейчас, кнопка стола и правка. */
export function LibraryRow({ name, kind, media, onTable, toggle, editor }: { name: string; kind: string; media: string | null; onTable: boolean; toggle: ReactNode; editor: ReactNode }) {
  return <section className="sheet library-row">
    <header>
      <Portrait media={media} name={name} size="s" />
      <div><h3>{name}</h3><p className="soft">{kind}</p></div>
      <span className={`table-tag${onTable ? " table-tag-on" : ""}`}>{onTable ? "На столе" : "В библиотеке"}</span>
    </header>
    <div className="row">{toggle}{editor}</div>
  </section>;
}
