"use client";

import { useEffect, useState } from "react";

export function ServerTimer({
  startedAt,
  initialSeconds,
  running,
}: {
  startedAt: string;
  initialSeconds: number;
  running: boolean;
}) {
  const elapsed = () =>
    initialSeconds +
    (running ? Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)) : 0);
  const [seconds, setSeconds] = useState(elapsed);
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(
      () =>
        setSeconds(
          initialSeconds +
            Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)),
        ),
      1000,
    );
    return () => window.clearInterval(id);
  }, [running, startedAt, initialSeconds]);
  return (
    <strong aria-live="polite">
      {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
    </strong>
  );
}
