"use client";

import { useEffect } from "react";
import { Icon, money } from "./ui";
import { syncNativeWidgets } from "./native-bridge";

export function computeWidgetMetrics({ summary, hasBudget, splits = [], savingsHistory = [] }) {
  const budgetLeftPaise = hasBudget ? (summary?.left || 0) : -(summary?.spent || 0);
  const budgetTotalPaise = hasBudget ? (summary?.budget || 0) : 0;
  const spentPaise = summary?.spent || 0;

  let splitsCount = 0;
  let splitsTotalPaise = 0;
  for (const split of splits) {
    if (split?.settled) continue;
    splitsCount += 1;
    const share = Number(split?.total_paise ?? split?.amount_paise ?? 0);
    if (Number.isFinite(share)) splitsTotalPaise += share;
  }

  let alternativesCount = 0;
  let alternativesSavedPaise = 0;
  for (const item of savingsHistory) {
    alternativesCount += 1;
    const saved = Number(item?.saved_paise ?? item?.difference_paise ?? item?.delta_paise ?? 0);
    if (Number.isFinite(saved) && saved > 0) alternativesSavedPaise += saved;
  }

  return {
    budgetLeftPaise,
    budgetTotalPaise,
    spentPaise,
    budgetLeftLabel: hasBudget
      ? (budgetLeftPaise < 0 ? `${money(Math.abs(budgetLeftPaise))} over` : money(budgetLeftPaise))
      : money(spentPaise),
    budgetSubLabel: hasBudget
      ? `${money(spentPaise)} of ${money(budgetTotalPaise)}`
      : "No monthly cap set",
    splitsCount,
    splitsTotalPaise,
    splitsLabel: splitsTotalPaise > 0 ? money(splitsTotalPaise) : String(splitsCount),
    splitsSubLabel: splitsCount === 1 ? "1 active split" : `${splitsCount} active splits`,
    alternativesCount,
    alternativesSavedPaise,
    alternativesLabel: alternativesSavedPaise > 0 ? money(alternativesSavedPaise) : String(alternativesCount),
    alternativesSubLabel: alternativesCount === 1 ? "1 alternative verified" : `${alternativesCount} alternatives verified`,
  };
}

export default function HomeWidgets({ summary, hasBudget, splits, savingsHistory, t }) {
  const m = computeWidgetMetrics({ summary, hasBudget, splits, savingsHistory });

  useEffect(() => {
    syncNativeWidgets({
      budgetLeft: m.budgetLeftLabel,
      budgetSub: m.budgetSubLabel,
      budgetPct: m.budgetTotalPaise > 0
        ? Math.max(0, Math.min(100, Math.round((m.spentPaise / m.budgetTotalPaise) * 100)))
        : 0,
      splitsValue: m.splitsLabel,
      splitsSub: m.splitsSubLabel,
      alternativesValue: m.alternativesLabel,
      alternativesSub: m.alternativesSubLabel,
    });
  }, [
    m.budgetLeftLabel,
    m.budgetSubLabel,
    m.budgetTotalPaise,
    m.spentPaise,
    m.splitsLabel,
    m.splitsSubLabel,
    m.alternativesLabel,
    m.alternativesSubLabel,
  ]);

  return (
    <section className="sotto-widgets" aria-label={t("Home widgets", "होम विजेट्स")}>
      <a className="sotto-widget-card" data-tone="rose" href="#sharing">
        <Icon name="split" size={20} />
        <span className="sotto-widget-label">{t("Splits", "बँटवारे")}</span>
        <strong className="sotto-widget-value">
          {m.splitsLabel}
          {m.splitsCount > 0 && <i className="sotto-widget-delta" aria-hidden="true" />}
        </strong>
        <span className="sotto-widget-meta">{m.splitsSubLabel}</span>
      </a>

      <a className="sotto-widget-card" data-tone="cobalt" href="#budgets">
        <Icon name="wallet" size={20} />
        <span className="sotto-widget-label">
          {hasBudget ? t("Budget Left", "बाकी बजट") : t("Spent", "खर्च")}
        </span>
        <strong className="sotto-widget-value">
          {m.budgetLeftLabel}
          <i className="sotto-widget-delta" aria-hidden="true" />
        </strong>
        <span className="sotto-widget-meta">{m.budgetSubLabel}</span>
      </a>

      <a className="sotto-widget-card" data-tone="amber" href="#savings">
        <div className="sotto-widget-copy">
          <span className="sotto-widget-label">{t("Alternatives Sourced", "खोजे गए विकल्प")}</span>
          <span className="sotto-widget-meta">{m.alternativesSubLabel}</span>
        </div>
        <strong className="sotto-widget-value">
          {m.alternativesLabel}
          <Icon name="arrow" size={16} />
        </strong>
      </a>
    </section>
  );
}
