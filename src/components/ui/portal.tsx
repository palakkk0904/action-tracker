"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Renders children into <body>.
 *
 * Overlays here are `position: fixed`, which is only relative to the viewport
 * when no ancestor has a transform/filter/perspective. Pages are wrapped in
 * `animate-fade-up`, whose `both` fill mode leaves `transform: translateY(0)`
 * on the wrapper for good — that makes it the containing block, so a fixed
 * overlay stretches to the full page height (growing with the row count)
 * instead of the window, pushing footers below the fold. Portalling out of
 * that subtree keeps overlays viewport-sized no matter what wraps the page.
 */
export function Portal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  // Rendered client-side only: document doesn't exist during SSR.
  useEffect(() => setMounted(true), []);

  return mounted ? createPortal(children, document.body) : null;
}
