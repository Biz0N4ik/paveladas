"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="gate"><section className="sheet"><h1>Страница не загрузилась</h1><p>Данные не пострадали. Попробуйте ещё раз, а если не поможет, скажите Мастеру.</p><button className="btn btn-main" onClick={reset}>Загрузить снова</button></section></main>;
}
