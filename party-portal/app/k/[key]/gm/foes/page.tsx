import { redirect } from "next/navigation";

/** Противники переехали в библиотеку «Существа». Старый адрес ведёт туда. */
export default async function Foes({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  redirect(`/k/${key}/gm/creatures`);
}
