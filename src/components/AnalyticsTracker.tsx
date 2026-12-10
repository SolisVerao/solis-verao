"use client";

import { useEffect, useRef } from "react";
import { getOrCaptureUtmContext, trackEvent } from "@/lib/analytics-client";

let lastPageViewSentAt = 0;

export function AnalyticsTracker() {
  const startTimeRef = useRef<number>(Date.now());
  const firedDepthsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const now = Date.now();
    if (now - lastPageViewSentAt > 1500) {
      lastPageViewSentAt = now;
      getOrCaptureUtmContext();
      trackEvent({
        eventType: "page_view",
        label: document.title || "Solis Verão",
      });
    }

    const checkScrollDepth = () => {
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const pct = Math.min(
        100,
        Math.round((window.scrollY / docHeight) * 100)
      );

      for (const milestone of [25, 50, 75, 100]) {
        if (pct >= milestone && !firedDepthsRef.current.has(milestone)) {
          firedDepthsRef.current.add(milestone);
          trackEvent({
            eventType: "scroll_depth",
            value: milestone,
            label: `${milestone}% da página`,
          });
        }
      }
    };

    let sentEngagement = false;
    const flushEngagement = () => {
      if (sentEngagement) return;
      const elapsedSec = Math.round((Date.now() - startTimeRef.current) / 1000);
      if (elapsedSec >= 1) {
        sentEngagement = true;
        trackEvent({
          eventType: "session_engagement",
          value: Math.min(3600, elapsedSec),
          label: `${elapsedSec}s na página`,
        });
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushEngagement();
      }
    };

    window.addEventListener("scroll", checkScrollDepth, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flushEngagement);

    return () => {
      window.removeEventListener("scroll", checkScrollDepth);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flushEngagement);
    };
  }, []);

  return null;
}
