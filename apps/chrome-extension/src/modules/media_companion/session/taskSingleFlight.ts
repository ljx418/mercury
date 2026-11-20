export type TaskSingleFlight = <T>(taskId: string, operation: () => Promise<T>) => Promise<T>;

export function createTaskSingleFlight(): TaskSingleFlight {
  const active = new Map<string, Promise<unknown>>();

  return <T>(taskId: string, operation: () => Promise<T>): Promise<T> => {
    const existing = active.get(taskId) as Promise<T> | undefined;
    if (existing) return existing;

    const current = operation();
    active.set(taskId, current);
    void current.finally(() => {
      if (active.get(taskId) === current) active.delete(taskId);
    }).catch(() => undefined);
    return current;
  };
}
