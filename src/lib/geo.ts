export interface RequestGeo {
  city: string;
  region: string;
  country: string;
}

export function getRequestGeo(request?: Request): RequestGeo {
  if (!request) {
    return { city: "", region: "", country: "" };
  }

  const nfGeoRaw = request.headers.get("x-nf-geo");
  if (nfGeoRaw) {
    try {
      const json = Buffer.from(nfGeoRaw, "base64").toString("utf8");
      const parsed = JSON.parse(json) as {
        city?: string;
        subdivision?: { code?: string; name?: string };
        country?: { code?: string };
      };
      return {
        city: String(parsed?.city || "").trim(),
        region: String(
          parsed?.subdivision?.code || parsed?.subdivision?.name || ""
        ).trim(),
        country: String(parsed?.country?.code || "").trim(),
      };
    } catch {
      // Segue para fallback de cabeçalhos padrão
    }
  }

  const city = request.headers.get("x-geo-city") || "";
  const region = request.headers.get("x-geo-region") || "";
  const country = request.headers.get("x-geo-country") || "";

  return {
    city: city.trim(),
    region: region.trim(),
    country: country.trim(),
  };
}
