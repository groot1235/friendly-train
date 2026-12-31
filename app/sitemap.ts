import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/pricing", "/terms", "/privacy", "/refund"].map((path) => ({
    url: new URL(
      path,
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    ).href,
  }));
}
