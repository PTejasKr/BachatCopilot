"use client";

import { useRef, useState } from "react";
import { priceInPaise } from "./money-state.mjs";
import { savingsGoalView } from "./savings-goals-state.mjs";
import { decimal, money } from "./ui";

function GoalEditor({ goal, onSave, onCancel, busy, t }) {
  const [error, setError] = useState("");

  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = fields.get("name").trim();
    const target = priceInPaise(fields.get("target"));
    if (!name || target === null) {
      setError(t("Enter a name and a positive target in rupees.", "नाम और रुपये में एक वैध लक्ष्य दर्ज करें।"));
      return;
    }
    setError("");
    onSave({
      id: goal?.id || crypto.randomUUID(),
      name,
      target_paise: target,
      target_date: fields.get("date") || null,
    });
  }

  return <form onSubmit={submit}>
    <fieldset disabled={busy}>
      <legend>{goal ? t("Edit savings goal", "बचत लक्ष्य बदलें") : t("New savings goal", "नया बचत लक्ष्य")}</legend>
      <label>{t("Goal name", "लक्ष्य का नाम")}
        <input name="name" required maxLength={80} defaultValue={goal?.name} />
      </label>
      <div className="pair">
        <label>{t("Target amount (₹)", "लक्ष्य राशि (₹)")}
          <input name="target" required inputMode="decimal" maxLength={20} defaultValue={goal ? decimal(goal.target_paise) : ""} />
        </label>
        <label>{t("Target date (optional)", "लक्ष्य तारीख (वैकल्पिक)")}
          <input type="date" name="date" defaultValue={goal?.target_date || ""} max="9999-12-31" />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button className="primary">{t("Save goal", "लक्ष्य सहेजें")}</button>
        {onCancel && <button type="button" onClick={onCancel}>{t("Cancel", "रद्द करें")}</button>}
      </div>
    </fieldset>
  </form>;
}

export default function SavingsGoals({ state, records, update, openHistory, t }) {
  const { goals, available } = savingsGoalView(state, records);
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [feedback, setFeedback] = useState(null);
  const editedGoal = goals.find(goal => goal.id === editing);
  const showEditor = !goals.length || editing === "new" || editedGoal;
  const goalDescription = (row) => row.revised.merchant + " · " + money(-row.delta_paise);

  async function run(action, message, finished) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      if (!await update(action)) {
        setFeedback({ error: true, text: t("This goal or comparison changed. Review the current list and try again.",
          "यह लक्ष्य या तुलना बदल गई है। मौजूदा सूची देखकर फिर कोशिश करें।") });
        return;
      }
      setFeedback({ text: message });
      finished?.();
    } catch {
      setFeedback({ error: true, text: t("Could not save changes in this browser.", "इस ब्राउज़र में बदलाव सहेजे नहीं जा सके।") });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="savings-goals">
    <section className="panel">
      <p>{t("Assign reductions backed by matched payments to a goal. Progress is saved in this browser and represents the amounts you assign.",
        "मिले हुए भुगतान से पुष्ट कटौतियाँ किसी लक्ष्य में जोड़ें। आपके जोड़े गए हिस्सों की प्रगति इसी ब्राउज़र में सहेजी जाती है।")}</p>
      {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
      {showEditor ? <GoalEditor key={editedGoal?.id || "new"} goal={editedGoal} t={t} busy={busy}
        onCancel={goals.length ? () => setEditing(null) : null}
        onSave={goal => run({type: editedGoal ? "edit" : "create", goal},
          t("Goal saved.", "लक्ष्य सहेजा गया।"), () => setEditing(null))} />
        : <button type="button" className="primary" disabled={busy} onClick={() => setEditing("new")}>
          {t("Add goal", "लक्ष्य जोड़ें")}
        </button>}
      {goals.map(goal => <article className="voice-confirm" key={goal.id} aria-label={goal.name}>
        <h3>{goal.name}</h3>
        <p>{money(goal.progress)} {t("of", "में से")} {money(goal.target_paise)}</p>
        <progress aria-label={t("Progress for ", "प्रगति ") + goal.name}
          max={goal.target_paise} value={Math.min(goal.progress, goal.target_paise)} />
        <p>{goal.remaining ? money(goal.remaining) + " " + t("remaining", "शेष") : t("Target reached", "लक्ष्य पूरा हुआ")}
          {goal.target_date && <> · {t("Due", "तारीख")} <time dateTime={goal.target_date}>{goal.target_date}</time></>}</p>
        {!!goal.cases.length && <ul className="goal-contributions">{goal.cases.map(row => <li key={row.id}>
          <span>{goalDescription(row)}</span>
          <button type="button" disabled={busy} aria-label={t("Undo contribution from ", "योगदान हटाएँ ") + row.revised.merchant}
            onClick={() => run({type: "undo", goalId: goal.id, caseId: row.id},
              t("Contribution returned to available reductions.", "योगदान वापस उपलब्ध कटौतियों में जोड़ दिया गया।"))}>
            {t("Undo", "हटाएँ")}
          </button>
        </li>)}</ul>}
        {removing === goal.id ? <div className="actions">
          <p>{t("Remove this goal and release its contributions?", "इस लक्ष्य को हटाकर योगदान वापस करें?")}</p>
          <button type="button" disabled={busy} onClick={() => run({type: "remove", goalId: goal.id},
            t("Goal removed.", "लक्ष्य हटा दिया गया।"), () => { setRemoving(null); setEditing(null); })}>
            {t("Remove goal", "लक्ष्य हटाएँ")}
          </button>
          <button type="button" disabled={busy} onClick={() => setRemoving(null)}>{t("Cancel", "रद्द करें")}</button>
        </div> : <div className="actions">
          <button type="button" disabled={busy} onClick={() => setEditing(goal.id)}>{t("Edit goal", "लक्ष्य बदलें")}</button>
          <button type="button" disabled={busy} onClick={() => setRemoving(goal.id)}>{t("Remove…", "हटाएँ…")}</button>
        </div>}
      </article>)}
    </section>

    <section className="panel" aria-label={t("Available reductions", "उपलब्ध कटौतियाँ")}>
      <h3>{t("Available reductions", "उपलब्ध कटौतियाँ")}</h3>
      {available.length === 0 ? <p>{t("There are no unassigned, payment-matched reductions. Save a paid comparison in Bill Check to add one.",
        "जोड़ने के लिए भुगतान से पुष्ट कोई कटौती उपलब्ध नहीं है। बिल जाँच में भुगतान वाली तुलना सहेजें।")}</p>
        : <>
          <p><strong>{money(available.reduce((total, row) => total - row.delta_paise, 0))}</strong>
            {" "}{t("available to assign", "जोड़ने के लिए उपलब्ध")}</p>
          {!goals.length && <p>{t("Create a goal to assign a reduction.", "कटौती जोड़ने के लिए लक्ष्य बनाएँ।")}</p>}
        </>}
      {available.map(row => <form className="voice-confirm" key={row.id} aria-label={goalDescription(row)}
        onSubmit={event => {
          event.preventDefault();
          const goalId = new FormData(event.currentTarget).get("goal");
          run({type: "assign", caseId: row.id, goalId}, t("Contribution confirmed.", "योगदान की पुष्टि हुई।"));
        }}>
        <p><strong>{goalDescription(row)}</strong> · <time dateTime={row.payment.paid_on}>{row.payment.paid_on}</time></p>
        {!!goals.length && <fieldset disabled={busy}>
          <label>{t("Assign to goal", "लक्ष्य में जोड़ें")}
            <select name="goal" required defaultValue={goals.length === 1 ? goals[0].id : ""}>
              <option value="" disabled>{t("Choose a goal", "लक्ष्य चुनें")}</option>
              {goals.map(goal => <option key={goal.id} value={goal.id}>{goal.name}</option>)}
            </select>
          </label>
          <button type="submit">{t("Confirm contribution", "योगदान की पुष्टि करें")}</button>
        </fieldset>}
      </form>)}
      <button type="button" onClick={openHistory}>{t("Open savings history", "बचत इतिहास खोलें")}</button>
    </section>
  </div>;
}
