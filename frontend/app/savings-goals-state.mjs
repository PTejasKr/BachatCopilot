import { recordSavingsCase } from "./savings-history-state.mjs";

const emptyState = { goals: [], allocations: {} };

function matchedCase(row) {
  const original = row.original?.total_paise;
  const revised = row.revised?.total_paise;
  return Boolean(row.id && row.original?.scan_id && row.revised?.scan_id &&
    Number.isSafeInteger(original) && original > 0 &&
    Number.isSafeInteger(revised) && revised > 0 &&
    row.delta_paise === revised - original &&
    row.payment?.amount_paise === revised &&
    ["sms", "screenshot"].includes(row.payment?.source));
}

function verifiedReductions(records) {
  return [...records].reverse().filter(matchedCase).reduce(recordSavingsCase, [])
    .filter(row => row.delta_paise < 0);
}

export function savingsGoalView(state = emptyState, records) {
  const reductions = verifiedReductions(records);
  const goalsById = new Map(state.goals.map(goal => [goal.id, []]));
  const available = [];
  for (const row of reductions) {
    const goalCases = goalsById.get(state.allocations[row.id]);
    if (goalCases) goalCases.push(row);
    else available.push(row);
  }
  const goals = state.goals.map(goal => {
    const cases = goalsById.get(goal.id);
    const progress = cases.reduce((sum, row) => sum - row.delta_paise, 0);
    return { ...goal, cases, progress, remaining: Math.max(0, goal.target_paise - progress) };
  });
  return { goals, available };
}

export function changeSavingsGoals(state = emptyState, records, action) {
  switch (action.type) {
    case "create": {
      if (state.goals.some(goal => goal.id === action.goal.id)) return state;
      return { ...state, goals: [...state.goals, action.goal] };
    }
    case "edit": {
      if (!state.goals.some(goal => goal.id === action.goal.id)) return state;
      return { ...state, goals: state.goals.map(goal => goal.id === action.goal.id ? action.goal : goal) };
    }
    case "remove": {
      if (!state.goals.some(goal => goal.id === action.goalId)) return state;
      return {
        goals: state.goals.filter(goal => goal.id !== action.goalId),
        allocations: Object.fromEntries(Object.entries(state.allocations).filter(([, goalId]) => goalId !== action.goalId)),
      };
    }
    case "assign": {
      if (!state.goals.some(goal => goal.id === action.goalId)) return state;
      if (!savingsGoalView(state, records).available.some(row => row.id === action.caseId)) return state;
      return { ...state, allocations: { ...state.allocations, [action.caseId]: action.goalId } };
    }
    case "undo": {
      if (state.allocations[action.caseId] !== action.goalId) return state;
      const allocations = { ...state.allocations };
      delete allocations[action.caseId];
      return { ...state, allocations };
    }
    default:
      return state;
  }
}

export function removeMissingContributions(state, records) {
  if (!state) return state;
  const remaining = new Set(records.map(row => row.id));
  const allocations = Object.entries(state.allocations);
  const filtered = allocations.filter(([caseId]) => remaining.has(caseId));
  return filtered.length === allocations.length ? state : { ...state, allocations: Object.fromEntries(filtered) };
}
