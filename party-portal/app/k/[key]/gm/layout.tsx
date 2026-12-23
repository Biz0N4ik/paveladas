import { requireGm } from "@/lib/session";
export default async function GmLayout({ children }: { children: React.ReactNode }) { await requireGm(); return children; }
