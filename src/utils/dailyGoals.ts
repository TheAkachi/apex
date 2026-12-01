import type {
  DailyPrioritiesRecord,
  DailyPriority,
  RecurringDailyGoal,
} from '../types/models';

/**
 * Combina as metas avulsas salvas em uma data específica com as metas diárias fixas ("Todos os dias")
 * vigentes para aquela data, preservando o status individual de conclusão de cada dia.
 */
export function getEffectiveDailyGoals(
  date: string,
  allPriorities: DailyPrioritiesRecord[],
  recurringGoals: RecurringDailyGoal[] = []
): DailyPriority[] {
  const storedItems = allPriorities.find((r) => r.date === date)?.items ?? [];
  const activeRecurringMap = new Map(recurringGoals.map((g) => [g.id, g]));
  const result: DailyPriority[] = [];
  const handledRecurringIds = new Set<string>();

  // 1. Inclui metas fixas vigentes para esta data (na ordem cadastrada)
  for (const rec of recurringGoals) {
    if (date < rec.createdDate) continue;
    const storedMatch = storedItems.find((item) => item.recurringGoalId === rec.id);
    handledRecurringIds.add(rec.id);
    if (storedMatch) {
      result.push({
        ...storedMatch,
        text: rec.text,
        category: rec.category,
      });
    } else {
      result.push({
        id: `${rec.id}_${date}`,
        text: rec.text,
        category: rec.category,
        done: false,
        recurringGoalId: rec.id,
      });
    }
  }

  // 2. Inclui metas avulsas do dia (e registros históricos concluídos de metas fixas já removidas)
  for (const item of storedItems) {
    if (item.recurringGoalId) {
      if (!handledRecurringIds.has(item.recurringGoalId) && !activeRecurringMap.has(item.recurringGoalId) && item.done) {
        result.push(item);
      }
      continue;
    }
    result.push(item);
  }

  return result;
}

/**
 * Alterna o estado concluído/pendente de uma meta diária (avulsa ou fixa) na lista persistida daquela data.
 */
export function toggleDailyGoalItem(
  date: string,
  goal: DailyPriority,
  storedItems: DailyPriority[]
): DailyPriority[] {
  const nowIso = new Date().toISOString();
  const exists = storedItems.some(
    (i) => i.id === goal.id || (goal.recurringGoalId && i.recurringGoalId === goal.recurringGoalId)
  );

  if (exists) {
    return storedItems.map((i) =>
      i.id === goal.id || (goal.recurringGoalId && i.recurringGoalId === goal.recurringGoalId)
        ? { ...i, text: goal.text, category: goal.category, done: !i.done, updatedAt: nowIso }
        : i
    );
  }

  return [
    ...storedItems,
    {
      ...goal,
      id: goal.recurringGoalId ? `${goal.recurringGoalId}_${date}` : goal.id,
      done: !goal.done,
      updatedAt: nowIso,
    },
  ];
}

/**
 * Retorna metas avulsas não concluídas de dias anteriores para facilitar reprogramação para hoje.
 */
export function getCarryOverGoals(
  todayDate: string,
  allPriorities: DailyPrioritiesRecord[]
): { date: string; goal: DailyPriority }[] {
  const items: { date: string; goal: DailyPriority }[] = [];
  for (const rec of allPriorities) {
    if (rec.date >= todayDate) continue;
    for (const g of rec.items) {
      if (!g.recurringGoalId && !g.done) {
        items.push({ date: rec.date, goal: g });
      }
    }
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}
