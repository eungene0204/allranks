"use client";

import { useEffect, useRef, useState } from "react";

export default function CopyLinkButton({ url }: { url: string }) {
  const [label, setLabel] = useState("Copy link");
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);
  async function copy() {
    clearTimeout(timeout.current);
    try { await navigator.clipboard.writeText(url); setLabel("Copied ✓"); }
    catch { window.prompt("Copy this link:", url); }
    timeout.current = setTimeout(() => setLabel("Copy link"), 2500);
  }
  return <button type="button" onClick={copy} aria-live="polite">{label}</button>;
}
