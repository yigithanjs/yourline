// @vitest-environment node
import { expect, it, vi } from "vitest";
import { sparringPool } from "@/lib/server/sparring-pool";

const query = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/private-data", () => ({
  createPrivateDataClient: () => ({
    from: () => ({ select: () => ({
      eq: (column: string) => column === "variant" ? { eq: query } : query(),
    }) }),
  }),
}));

it("does not mix variants after a temporary failure and recovers on the next request", async () => {
  query.mockResolvedValueOnce({ error: { code: "503" } })
    .mockResolvedValueOnce({ data: [{ username: "A" }] });
  expect(await sparringPool("standard", 1500, () => ["local"])).toEqual(["local"]);
  expect(query).toHaveBeenCalledTimes(1);
  expect(await sparringPool("standard", 1500, () => [])).toEqual(["A"]);
  query.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [{ username: "B" }] });
  expect(await sparringPool("atomic", 1500, () => [])).toEqual([]);
  expect(await sparringPool("atomic", 1500, () => [])).toEqual(["B"]);
});

it("uses the legacy query only for the missing variant column on Standard", async () => {
  const error = { code: "42703", message: "column rating_sparring_pools.variant does not exist" };
  query.mockResolvedValueOnce({error}).mockResolvedValueOnce({data:[{ username: "C" }]});
  expect(await sparringPool("standard", 1600, () => [])).toEqual(["C"]);
  query.mockResolvedValueOnce({error});
  await expect(sparringPool("crazyhouse", 1600, () => [])).rejects.toEqual(error);
});

it("refreshes successful pools and keeps the last known list through short outages", async () => {
  vi.useFakeTimers();
  try {
    query.mockResolvedValueOnce({data:[{username:"D"}]}).mockRejectedValueOnce(Error("offline"))
      .mockResolvedValueOnce({data:[{username:"E"}]});
    const load = () => sparringPool("atomic", 1800, () => []);
    expect(await load()).toEqual(["D"]);
    expect(await load()).toEqual(["D"]);
    vi.advanceTimersByTime(301000);
    expect(await load()).toEqual(["D"]);
    expect(await load()).toEqual(["E"]);
  } finally { vi.useRealTimers(); }
});
