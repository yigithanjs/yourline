import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Chess } from "chess.js";
import Layout from "@/app/(dashboard)/dashboard/layout";
import Dashboard from "@/app/(dashboard)/dashboard/page";
import curriculum from "@/components/dashboard/journey/curriculum.json";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/sidebar", () => ({
  Sidebar: () => <aside>Sidebar</aside>,
}));
vi.mock("@/components/dashboard/dashboard-footer-links", () => ({
  DashboardFooterLinks: () => null,
}));

describe("Dashboard journey", () => {
  it("keeps the sidebar and one path without the quest rail or guide", () => {
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(
      <Layout>
        <Dashboard />
      </Layout>,
    );
    expect(host.querySelector("aside")?.textContent).toBe("Sidebar");
    expect(host.querySelectorAll("main [data-era]")).toHaveLength(7);
    expect(host.querySelectorAll("main .opening")).toHaveLength(0);
    expect(
      [...host.querySelectorAll("[data-player]")].map((el) =>
        el.getAttribute("data-player"),
      ),
    ).toEqual([
      "philidor",
      "anderssen",
      "morphy",
      "steinitz",
      "capablanca",
      "reti",
      "nimzowitsch",
      "botvinnik",
      "tal",
      "petrosian",
      "fischer",
      "karpov",
      "kasparov",
      "carlsen",
      "alphazero",
    ]);
    expect(host.textContent).not.toMatch(
      /daily quests|streak|training method/i,
    );
  });

  it("replays every game and reaches each opening diagram", () => {
    for (const era of curriculum) {
      for (const item of [...era.players, ...era.openings]) {
        if ("id" in item && item.id === "philidor") continue;
        const board = new Chess();
        for (const san of item.moves.split(" ")) board.move(san);
        if ("position" in item)
          expect(board.fen().split(" ")[0]).toBe(item.position);
      }
    }
  });
});
