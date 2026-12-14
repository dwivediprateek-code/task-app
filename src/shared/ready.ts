/** Ready tasks are in due order, then the order they became Ready, with the ID breaking a tie. */
export type ReadyOrder = { id: string; readySince: string; dueOn: string | null };

/** AC-005.1: overdue first, then due today, then later by day, then none. Moments sort as text. */
export function compareReady(a: ReadyOrder, b: ReadyOrder): number {
  if (a.dueOn !== b.dueOn) {
    if (a.dueOn === null) return 1;
    if (b.dueOn === null) return -1;
    return a.dueOn < b.dueOn ? -1 : 1;
  }
  const byMoment = a.readySince < b.readySince ? -1 : a.readySince > b.readySince ? 1 : 0;
  if (byMoment !== 0) return byMoment;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** AC-002.7 and AC-002.8: the person's places in their own order, without empty ones. */
export function groupByPlace<
  Place extends { id: string },
  Task extends { placeId: string; id: string; readySince: string; dueOn: string | null },
>(places: readonly Place[], tasks: readonly Task[]): { place: Place; tasks: Task[] }[] {
  const groups: { place: Place; tasks: Task[] }[] = [];
  for (const place of places) {
    const inside = tasks.filter((task) => task.placeId === place.id).sort(compareReady);
    if (inside.length > 0) groups.push({ place, tasks: inside });
  }
  return groups;
}
