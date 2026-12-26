"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Экран для телевизора: тихо перечитывает, что сейчас выбрано Мастером. */
export function ScreenRefresh({ every = 3000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, every);
    return () => clearInterval(timer);
  }, [router, every]);
  return null;
}
