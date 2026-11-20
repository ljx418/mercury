import { describe, expect, it, vi } from "vitest";

import { createTaskSingleFlight } from "../taskSingleFlight";

describe("createTaskSingleFlight", () => {
  it("shares one operation for concurrent calls on the same task", async () => {
    let release!: (value: string) => void;
    const pending = new Promise<string>((resolve) => { release = resolve; });
    const operation = vi.fn(() => pending);
    const run = createTaskSingleFlight();

    const first = run("media_task_" + "a".repeat(32), operation);
    const second = run("media_task_" + "a".repeat(32), operation);

    expect(second).toBe(first);
    expect(operation).toHaveBeenCalledOnce();
    release("ready");
    await expect(first).resolves.toBe("ready");
  });

  it("releases a failed task so an explicit later action can start again", async () => {
    const operation = vi.fn()
      .mockRejectedValueOnce(new Error("failed"))
      .mockResolvedValueOnce("ready");
    const run = createTaskSingleFlight();
    const taskId = "media_task_" + "b".repeat(32);

    await expect(run(taskId, operation)).rejects.toThrow("failed");
    await expect(run(taskId, operation)).resolves.toBe("ready");
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it("does not serialize different tasks", async () => {
    const run = createTaskSingleFlight();
    const starts: string[] = [];

    const first = run("media_task_" + "c".repeat(32), async () => {
      starts.push("first");
      return "one";
    });
    const second = run("media_task_" + "d".repeat(32), async () => {
      starts.push("second");
      return "two";
    });

    await expect(Promise.all([first, second])).resolves.toEqual(["one", "two"]);
    expect(starts).toEqual(["first", "second"]);
  });
});
