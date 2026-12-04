import { describe, expect, test } from "bun:test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/integrations/supabase/types";
import { loadCloudHistory, mergeMessages, saveCloudMessage } from "../src/lib/chat-history";

const message = (id: string, timestamp: number) => ({ id, timestamp, sender: "Tester", text: "Hello" });
const clientWithFetch = (handler: typeof fetch) => createClient<Database>(
  "https://example.test", "test-key",
  { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: handler } },
);

describe("optional chat history", () => {
  test("merges local and cloud history by ID in timestamp order", () => {
    expect(mergeMessages([message("later", 200), message("shared", 100)],
      [message("shared", 100), message("first", 50)]).map((row) => row.id))
      .toEqual(["first", "shared", "later"]);
  });

  test("loads the last 100 messages from only the requested room, displayed ascending", async () => {
    const client = clientWithFetch(async (input) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("room_code")).toBe("eq.ABC234");
      expect(url.searchParams.get("order")).toBe("timestamp.desc");
      expect(url.searchParams.get("limit")).toBe("100");
      const rows = Array.from({ length: 105 }, (_, index) => message(String(index), index))
        .sort((a, b) => b.timestamp - a.timestamp).slice(0, Number(url.searchParams.get("limit")));
      return new Response(JSON.stringify(rows), { headers: { "Content-Type": "application/json" } });
    });
    const history = await loadCloudHistory(client, "ABC234");
    expect(history).toHaveLength(100);
    expect(history[0].timestamp).toBe(5);
    expect(history[99].timestamp).toBe(104);
  });

  test("saves the same peer message with duplicate-ignore, without updates", async () => {
    let calls = 0;
    const client = clientWithFetch(async (input, init) => {
      calls++;
      expect(new URL(String(input)).searchParams.get("on_conflict")).toBe("id");
      expect(new Headers(init?.headers).get("Prefer")).toContain("resolution=ignore-duplicates");
      expect(JSON.parse(String(init?.body))).toEqual({ ...message("peer-id", 123), room_code: "ABC234" });
      return new Response(null, { status: 201 });
    });
    await saveCloudMessage(client, "ABC234", message("peer-id", 123));
    expect(calls).toBe(1);
  });

  test("missing cloud client keeps history and sending usable", async () => {
    expect(await loadCloudHistory(null, "ABC234")).toEqual([]);
    await expect(saveCloudMessage(null, "ABC234", message("offline", 1))).resolves.toBeUndefined();
  });

  test("cloud read and write failures never escape to chat", async () => {
    const client = clientWithFetch(async () => new Response(JSON.stringify({ message: "Unavailable" }), {
      status: 403, headers: { "Content-Type": "application/json" },
    }));
    expect(await loadCloudHistory(client, "ABC234")).toEqual([]);
    await expect(saveCloudMessage(client, "ABC234", message("offline", 1))).resolves.toBeUndefined();
  });
});