"use client";

import type { AnalyticsEventType } from "@/types/analytics";

const VISITOR_KEY = "solis_vid_v1";
const SESSION_KEY = "solis_sid_v1";
const UTM_KEY = "solis_utm_v1";

interface UtmContext {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  referrer: string;
}

export interface TrackEventPayload {
  eventType: AnalyticsEventType;
  productId?: string;
  productName?: string;
  variantLabel?: string;
  category?: string;
  label?: string;
  section?: string;
  value?: number;
  meta?: Record<string, string | number | boolean>;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function getAnalyticsIdentity(): {
  visitorId: string;
  sessionId: string;
} {
  if (typeof window === "undefined") {
    return { visitorId: "", sessionId: "" };
  }

  let visitorId = "";
  let sessionId = "";
  try {
    visitorId = window.localStorage.getItem(VISITOR_KEY) || "";
    if (!visitorId) {
      visitorId = makeId("v");
      window.localStorage.setItem(VISITOR_KEY, visitorId);
    }
  } catch {
    visitorId = makeId("v");
  }

  try {
    sessionId = window.sessionStorage.getItem(SESSION_KEY) || "";
    if (!sessionId) {
      sessionId = makeId("s");
      window.sessionStorage.setItem(SESSION_KEY, sessionId);
    }
  } catch {
    sessionId = makeId("s");
  }

  return { visitorId, sessionId };
}

export function getOrCaptureUtmContext(): UtmContext {
  if (typeof window === "undefined") {
    return { utmSource: "", utmMedium: "", utmCampaign: "", referrer: "" };
  }

  let stored: UtmContext = {
    utmSource: "",
    utmMedium: "",
    utmCampaign: "",
    referrer: "",
  };

  try {
    const raw = window.sessionStorage.getItem(UTM_KEY);
    if (raw) {
      stored = { ...stored, ...JSON.parse(raw) };
    }
  } catch {
    // Ignora erro de storage
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const src = params.get("utm_source")?.trim() || "";
    const med = params.get("utm_medium")?.trim() || "";
    const camp = params.get("utm_campaign")?.trim() || "";
    const ref =
      document.referrer && !document.referrer.includes(window.location.host)
        ? document.referrer
        : "";

    if (src || med || camp) {
      stored = {
        utmSource: src || stored.utmSource,
        utmMedium: med || stored.utmMedium,
        utmCampaign: camp || stored.utmCampaign,
        referrer: ref || stored.referrer,
      };
    } else if (ref && !stored.referrer) {
      stored.referrer = ref;
    }

    window.sessionStorage.setItem(UTM_KEY, JSON.stringify(stored));
  } catch {
    // Ignora erro de storage
  }

  return stored;
}

export function trackEvent(payload: TrackEventPayload): void {
  if (typeof window === "undefined") return;

  const { visitorId, sessionId } = getAnalyticsIdentity();
  const utm = getOrCaptureUtmContext();

  const body = JSON.stringify({
    ...payload,
    sessionId,
    visitorId,
    path: window.location.pathname || "/",
    utmSource: utm.utmSource,
    utmMedium: utm.utmMedium,
    utmCampaign: utm.utmCampaign,
    referrer: utm.referrer,
  });

  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/track", blob)) {
        return;
      }
    }
  } catch {
    // Segue para fetch keepalive
  }

  fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
