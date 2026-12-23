import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      { userAgent: ["ExaSearchBot-Images", "GPTBot", "PerplexityBot", "OAI-SearchBot"], allow: "/", disallow: "/ranking/*/poster" },
      { userAgent: ["meta-externalagent", "meta-webindexer"], allow: "/", disallow: ["/ranking/*/poster", "/ranking/*/card"] },
      { userAgent: "SERankingBacklinksBot", allow: "/", disallow: "/country/" },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
