import { describe, expect, test } from "bun:test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/integrations/supabase/types";
import { createPersistentRoom, dismissPersistentRoom, getRoomStatus } from "../src/lib/rooms";

const clientWithFetch = (handler: typeof fetch) => createClient<Database>(
  "https://example.test", "test-key",
  { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: handler } },
);

const roomResponse = (dismissedAt: string | null) => new Response(
  JSON.stringify({ code: "ABC234", dismissed_at: dismissedAt }),
  { headers: { "Content-Type": "application/json" } },
);

describe("persistent rooms", () => {
  test("an active room passes the join check", async () => {
    const client = clientWithFetch(async (input) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("code")).toBe("eq.ABC234");
      expect(url.searchParams.get("select")).toBe("code,dismissed_at");
      return roomResponse(null);
    });
    expect(await getRoomStatus(client, "abc234")).toBe("active");
  });

  test("dismissed and missing rooms are rejected distinctly", async () => {
    const dismissedClient = clientWithFetch(async () => roomResponse("2026-12-08T17:00:00Z"));
    expect(await getRoomStatus(dismissedClient, "ABC234")).toBe("dismissed");

    const missingClient = clientWithFetch(async () => new Response(
      JSON.stringify({ code: "PGRST116", message: "No rows" }),
      { status: 406, headers: { "Content-Type": "application/json" } },
    ));
    expect(await getRoomStatus(missingClient, "ABC234")).toBe("not-found");
  });

  test("creation retries a code collision and enters only with the inserted code", async () => {
    const insertedCodes: string[] = [];
    const insertedHashes: string[] = [];
    const client = clientWithFetch(async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      insertedCodes.push(body.code);
      insertedHashes.push(body.creator_token_hash);
      if (insertedCodes.length === 1) {
        return new Response(JSON.stringify({ code: "23505", message: "Duplicate code" }), {
          status: 409, headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(null, { status: 201 });
    });
    const codes = ["ABC234", "DEF567"];
    const { code, creatorToken } = await createPersistentRoom(client, "Host", () => codes.shift()!);
    expect(code).toBe("DEF567");
    expect(insertedCodes).toEqual(["ABC234", "DEF567"]);
    expect(creatorToken).toMatch(/^[0-9a-f]{64}$/);
    // Only the SHA-256 hash is sent to the database, never the raw token.
    expect(insertedHashes[1]).toMatch(/^[0-9a-f]{64}$/);
    expect(insertedHashes[1]).not.toBe(creatorToken);
  });

  test("dismissal calls the guarded RPC with the normalized code and creator token", async () => {
    let calls = 0;
    const client = clientWithFetch(async (input, init) => {
      calls += 1;
      expect(new URL(String(input)).pathname).toBe("/rest/v1/rpc/dismiss_room");
      expect(JSON.parse(String(init?.body))).toEqual({ p_code: "ABC234", p_token: "secret-token" });
      return new Response(JSON.stringify(true), { headers: { "Content-Type": "application/json" } });
    });
    expect(await dismissPersistentRoom(client, "abc234", "secret-token")).toBe(true);
    expect(calls).toBe(1);
  });

  test("dismissal without a creator token never reaches the RPC", async () => {
    let calls = 0;
    const client = clientWithFetch(async () => {
      calls += 1;
      return new Response(JSON.stringify(true), { headers: { "Content-Type": "application/json" } });
    });
    expect(await dismissPersistentRoom(client, "ABC234", null)).toBe(false);
    expect(calls).toBe(0);
  });
});
