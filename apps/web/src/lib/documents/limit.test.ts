import { expect, it } from "vitest";
import { createLimiter } from "./limit";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

it("runs at most `max` tasks at once, in order", async () => {
  const limiter = createLimiter(2);
  const gates = [deferred(), deferred(), deferred(), deferred()];
  const started: number[] = [];
  const runs = gates.map((g, i) =>
    limiter.run(async () => {
      started.push(i);
      await g.promise;
      return i;
    }),
  );
  await Promise.resolve();
  expect(started).toEqual([0, 1]);
  expect(limiter.waiting).toBe(2);

  gates[1]?.resolve();
  await runs[1];
  await Promise.resolve();
  expect(started).toEqual([0, 1, 2]);
  expect(limiter.active).toBe(2);

  for (const g of gates) g.resolve();
  expect(await Promise.all(runs)).toEqual([0, 1, 2, 3]);
  expect(limiter.active).toBe(0);
});

it("frees the slot when a task throws", async () => {
  const limiter = createLimiter(1);
  await expect(
    limiter.run(async () => {
      throw new Error("x");
    }),
  ).rejects.toThrow("x");
  expect(await limiter.run(async () => "ok")).toBe("ok");
  expect(limiter.active).toBe(0);
});
