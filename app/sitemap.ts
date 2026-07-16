import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-config";

const INDEXABLE_ROUTES = [
  "/dashboard",
  "/train/rating-sparring",
  "/train/guess-the-move",
  "/train/your-games",
  "/analysis-board",
  "/privacy",
  "/terms",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXABLE_ROUTES.map((path) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: path === "/dashboard" ? "weekly" : "monthly",
    priority: path === "/dashboard" ? 1 : path.startsWith("/train/") ? 0.8 : 0.5,
  }));
}
