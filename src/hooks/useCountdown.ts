"use client";

import { useEffect, useState } from "react";

export function useCountdown(targetIso: string) {
  const [now, setNow] = useState(() => Date.now());
  const target = new Date(targetIso).getTime();

  useEffect(() => {
    if (Number.isNaN(target)) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= target) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [target]);

  const diff = Number.isNaN(target) ? 0 : Math.max(0, target - now);
  return {
    hours: Math.floor(diff / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
    done: diff === 0,
  };
}
