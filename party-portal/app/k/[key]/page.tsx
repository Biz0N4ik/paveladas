import { redirect } from "next/navigation";
import { base, requireMember } from "@/lib/session";
export default async function Home() {
  const user = await requireMember();
  redirect(await base() + (user.role === "gm" ? "/gm" : user.slug ? `/hero/${user.slug}` : "/story"));
}
