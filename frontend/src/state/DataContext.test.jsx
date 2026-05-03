import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, waitFor } from "@testing-library/react";
import { DataProvider, useData } from "./DataContext";

function Probe({ onReady }) {
  const ctx = useData();
  React.useEffect(() => {
    onReady(ctx);
  });
  return null;
}

let originalFetch;

beforeEach(() => {
  originalFetch = globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("DataProvider.fetchItems", () => {
  it("builds a paginated URL with q/page/limit and stores results", async () => {
    const captured = { url: null };
    globalThis.fetch = vi.fn(async (url) => {
      captured.url = url;
      return new Response(
        JSON.stringify({
          items: [{ id: 1, name: "Laptop", category: "Electronics", price: 100 }],
          total: 1,
          page: 1,
          limit: 50,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    let api;
    render(
      <DataProvider>
        <Probe onReady={(ctx) => (api = ctx)} />
      </DataProvider>,
    );

    await act(async () => {
      await api.fetchItems({ q: "lap", page: 1, limit: 50 });
    });

    expect(captured.url).toBe("/api/items?q=lap&page=1&limit=50");
    await waitFor(() => expect(api.items).toHaveLength(1));
    expect(api.total).toBe(1);
    expect(api.page).toBe(1);
    expect(api.limit).toBe(50);
  });

  it("omits q from the URL when empty", async () => {
    const captured = { url: null };
    globalThis.fetch = vi.fn(async (url) => {
      captured.url = url;
      return new Response(
        JSON.stringify({ items: [], total: 0, page: 2, limit: 25 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    let api;
    render(
      <DataProvider>
        <Probe onReady={(ctx) => (api = ctx)} />
      </DataProvider>,
    );

    await act(async () => {
      await api.fetchItems({ page: 2, limit: 25 });
    });

    expect(captured.url).toBe("/api/items?page=2&limit=25");
  });

  it("propagates an AbortError when the signal is aborted", async () => {
    globalThis.fetch = vi.fn(
      (url, opts) =>
        new Promise((_, reject) => {
          opts?.signal?.addEventListener("abort", () => {
            const err = new Error("aborted");
            err.name = "AbortError";
            reject(err);
          });
        }),
    );

    let api;
    render(
      <DataProvider>
        <Probe onReady={(ctx) => (api = ctx)} />
      </DataProvider>,
    );

    const controller = new AbortController();
    const pending = api.fetchItems({ signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });

  it("throws on non-OK response", async () => {
    globalThis.fetch = vi.fn(
      async () => new Response("boom", { status: 500 }),
    );

    let api;
    render(
      <DataProvider>
        <Probe onReady={(ctx) => (api = ctx)} />
      </DataProvider>,
    );

    await expect(api.fetchItems()).rejects.toThrow(/500/);
  });
});
