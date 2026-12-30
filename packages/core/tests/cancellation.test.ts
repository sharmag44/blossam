import { afterEach, describe, expect, it, vi } from "vitest";
import { Blossam } from "../src/index.js";
afterEach(() => vi.unstubAllGlobals());
describe("caller cancellation", () => {
  it("rejects pre-aborted init without fetch or fallback", async () => {
    const controller = new AbortController();
    const reason = new Error("cancelled"); controller.abort(reason);
    const fetchMock = vi.fn(); const fallback = vi.fn(() => new Response("fallback"));
    vi.stubGlobal("fetch", fetchMock);
    const policy = Blossam.create<Response>({ name: "pre", retry: 3, fallback });
    await expect(policy.fetch("https://example.test", { signal: controller.signal })).rejects.toBe(reason);
    expect(fetchMock).not.toHaveBeenCalled(); expect(fallback).not.toHaveBeenCalled();
  });
  it("uses Request signal unless init overrides it", async () => {
    const controller = new AbortController(); const reason = new Error("request abort");
    const request = new Request("https://example.test", { signal: controller.signal }); controller.abort(reason);
    const fetchMock = vi.fn(async () => new Response("ok")); vi.stubGlobal("fetch", fetchMock);
    const policy = Blossam.create({ name: "request" });
    await expect(policy.fetch(request)).rejects.toBe(reason);
    expect(fetchMock).not.toHaveBeenCalled();
    const override = new AbortController();
    await expect(policy.fetch(request, { signal: override.signal })).resolves.toBeInstanceOf(Response);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("aborts an in-flight attempt with timeout and skips retry and fallback", async () => {
    const controller = new AbortController(); const reason = new Error("in flight");
    let seen: AbortSignal | undefined;
    const fetchMock = vi.fn((_input: unknown, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      seen = init.signal ?? undefined; seen?.addEventListener("abort", () => reject(seen?.reason), { once: true });
    }));
    const fallback = vi.fn(() => new Response("fallback")); vi.stubGlobal("fetch", fetchMock);
    const policy = Blossam.create<Response>({ name: "flight", timeout: 1000, retry: 3, fallback });
    const pending = policy.fetch("https://example.test", { signal: controller.signal });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1)); controller.abort(reason);
    await expect(pending).rejects.toBe(reason);
    expect(seen?.aborted).toBe(true); expect(fetchMock).toHaveBeenCalledTimes(1); expect(fallback).not.toHaveBeenCalled();
  });
  it("interrupts retry backoff on caller abort", async () => {
    const controller = new AbortController(); const reason = new Error("backoff");
    const fetchMock = vi.fn(async () => { throw new Error("network"); }); vi.stubGlobal("fetch", fetchMock);
    const policy = Blossam.create({ name: "retry", retry: { maxAttempts: 3, initialDelay: 1000, jitter: "none" } });
    const pending = policy.fetch("https://example.test", { signal: controller.signal });
    const assertion = expect(pending).rejects.toBe(reason);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 20)); controller.abort(reason);
    await assertion; expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("removes aborted callers from the bulkhead queue", async () => {
    let finish!: (value: Response) => void;
    const fetchMock = vi.fn().mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; })).mockResolvedValue(new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    const policy = Blossam.create({ name: "queue", bulkhead: { maxConcurrent: 1, maxQueueSize: 1 } });
    const first = policy.fetch("https://example.test/first");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const controller = new AbortController(); const reason = new Error("queued");
    const queued = policy.fetch("https://example.test/queued", { signal: controller.signal });
    const assertion = expect(queued).rejects.toBe(reason); controller.abort(reason); await assertion;
    const next = policy.fetch("https://example.test/next"); finish(new Response("first"));
    await expect(first).resolves.toBeInstanceOf(Response); await expect(next).resolves.toBeInstanceOf(Response);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
it('stops waiting for an in-flight fallback on caller abort', async () => {
  const controller = new AbortController();
  const reason = new Error('fallback cancelled');
  const fetchMock = vi.fn(async () => { throw new Error('network'); });
  vi.stubGlobal('fetch', fetchMock);
  let started!: () => void;
  const fallbackStarted = new Promise<void>((resolve) => { started = resolve; });
  const fallback = vi.fn(() => { started(); return new Promise<Response>(() => { }); });
  const policy = Blossam.create<Response>({ name: 'fallback-abort', fallback });
  const pending = policy.fetch('https://example.test', { signal: controller.signal });
  const rejection = expect(pending).rejects.toBe(reason);
  await fallbackStarted;
  controller.abort(reason);
  await rejection;
  expect(fallback).toHaveBeenCalledTimes(1);
});