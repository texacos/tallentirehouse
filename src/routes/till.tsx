import { createFileRoute } from "@tanstack/react-router";
import { TillScreen } from "@/components/till/TillScreen";
export const Route = createFileRoute("/till")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Shop Till — Tallentire House" },
      {
        name: "description",
        content:
          "Tallentire House Shop till in Galle Fort. Staff PIN access, live inventory and multi-currency baskets.",
      },
      { property: "og:title", content: "Shop Till — Tallentire House" },
      { property: "og:description", content: "The Tallentire House staff till for Galle Fort." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: TillScreen,
});
