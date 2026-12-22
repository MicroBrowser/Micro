import { useContext, useMemo } from "react";
import { Favicon, SiteIcons } from "./Tabs";

// Time stores hostnames, while cached origins include schemes and ports.
export function useSiteOrigins() {
  const icons = useContext(SiteIcons);
  return useMemo(() => {
    const origins = new Map<string, string>();
    for (const origin of Object.keys(icons)) {
      if (URL.canParse(origin)) origins.set(new URL(origin).hostname.replace(/\.$/, ""), origin);
    }
    return origins;
  }, [icons]);
}

export function SiteMark({ site, origins }: { site: string; origins: Map<string, string> }) {
  return <Favicon host={site} url={origins.get(site) ?? ""} />;
}
