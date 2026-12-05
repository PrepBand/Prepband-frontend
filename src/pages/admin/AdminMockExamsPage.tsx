import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Archive, Loader2, Plus, RotateCcw, Send, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { api, ApiError, describeError } from "../../lib/apiClient";
import { MODULE_LABELS, type AdminMockExam, type AdminTest, type Module } from "../../lib/adminTypes";
import { StatusPill } from "./AdminTestsPage";

type Message = { kind: "error" | "success"; text: string; problems?: string[] };

/** An API error as a headline plus its list of problems, if any. */
function asMessage(err: unknown, fallback: string): Message {
  if (err instanceof ApiError) return { kind: "error", text: err.message, problems: err.details };
  return { kind: "error", text: describeError(err, fallback) };
}

/**
 * Mock exams (2026-11-26): each one bundles a published Listening,
 * Reading, Writing and Speaking test. Students only ever take full mock
 * exams, and a mock exam goes live only when all four modules are ready.
 */
export function AdminMockExamsPage() {
  const [exams, setExams] = useState<AdminMockExam[] | null>(null);
  const [tests, setTests] = useState<AdminTest[]>([]);
  const [error, setError] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const load = useCallback(() => {
    Promise.all([api.get<AdminMockExam[]>("/admin/mock-exams"), api.get<AdminTest[]>("/admin/tests")])
      .then(([examList, testList]) => {
        setExams(examList);
        setTests(testList);
      })
      .catch((err) => setError(describeError(err, "Failed to load mock exams.")));
  }, []);

  useEffect(load, [load]);

  const replace = (updated: AdminMockExam) => setExams((list) => (list ?? []).map((e) => (e.id === updated.id ? updated : e)));

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newTitle.trim().length < 3) {
      setCreateError("Give the mock exam a title of at least 3 characters.");
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const created = await api.post<AdminMockExam>("/admin/mock-exams", { title: newTitle.trim() });
      setExams((list) => [...(list ?? []), created]);
      setNewTitle("");
    } catch (err) {
      setCreateError(describeError(err, "Failed to create the mock exam."));
    } finally {
      setCreating(false);
    }
  };

  return (
    <AdminLayout title="Mock exams">
      <div className="page-heading admin-heading-row">
        <div>
          <h1>Mock exams</h1>
          <p>
            Students take full mock exams only. Each one needs a published Listening, Reading, Writing and Speaking test,
            and goes live when you publish it. Build the tests themselves in <Link className="admin-link" to="/admin/tests">Tests</Link>.
          </p>
        </div>
      </div>

      <form className="dashboard-card admin-card admin-form mock-exam-create" onSubmit={create}>
        <label className="admin-field admin-field-wide">
          <span>New mock exam</span>
          <input className="form-input" placeholder="e.g. Mock Exam 2" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
        </label>
        <button type="submit" className="button button-primary" disabled={creating}>
          {creating ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />} Create
        </button>
        {createError && <p className="form-banner form-banner-error" role="alert">{createError}</p>}
      </form>

      {error && <p className="form-banner form-banner-error" role="alert">{error}</p>}
      {exams === null && !error && (
        <p className="auth-status-row">
          <Loader2 size={16} className="spin" aria-hidden="true" /> Loading…
        </p>
      )}
      {exams !== null && exams.length === 0 && <p className="admin-muted">No mock exams yet. Create the first one above.</p>}

      <div className="mock-exam-admin-list">
        {(exams ?? []).map((exam) => (
          <MockExamCard
            key={exam.id}
            exam={exam}
            tests={tests}
            onChange={replace}
            onDeleted={() => setExams((list) => (list ?? []).filter((e) => e.id !== exam.id))}
          />
        ))}
      </div>
    </AdminLayout>
  );
}

function MockExamCard({
  exam,
  tests,
  onChange,
  onDeleted,
}: {
  exam: AdminMockExam;
  tests: AdminTest[];
  onChange: (exam: AdminMockExam) => void;
  onDeleted: () => void;
}) {
  const [title, setTitle] = useState(exam.title);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const archived = exam.status === "archived";

  const publishedByModule = useMemo(() => {
    const map: Record<Module, AdminTest[]> = { listening: [], reading: [], writing: [], speaking: [] };
    for (const test of tests) if (test.status === "published") map[test.module]?.push(test);
    return map;
  }, [tests]);

  const run = async (action: () => Promise<AdminMockExam | null>, success: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const updated = await action();
      if (updated) onChange(updated);
      setMessage({ kind: "success", text: success });
    } catch (err) {
      setMessage(asMessage(err, "That didn't work."));
    } finally {
      setBusy(false);
    }
  };

  const setSlot = (module: Module, testId: string) =>
    run(() => api.patch<AdminMockExam>(`/admin/mock-exams/${exam.id}`, { [`${module}_test_id`]: testId || null }), `${MODULE_LABELS[module]} updated.`);

  const saveTitle = () => {
    if (title.trim() === exam.title) return;
    void run(() => api.patch<AdminMockExam>(`/admin/mock-exams/${exam.id}`, { title: title.trim() }), "Title saved.");
  };

  const remove = () => {
    if (!window.confirm(`Delete “${exam.title}”? This can't be undone.`)) return;
    setBusy(true);
    api
      .delete(`/admin/mock-exams/${exam.id}`)
      .then(onDeleted)
      .catch((err) => {
        setMessage({ kind: "error", text: describeError(err, "Couldn't delete it.") });
        setBusy(false);
      });
  };

  return (
    <section className="dashboard-card admin-card mock-exam-admin-card" aria-labelledby={`exam-title-${exam.id}`}>
      <div className="mock-exam-admin-head">
        <label className="admin-field admin-field-wide">
          <span id={`exam-title-${exam.id}`}>Title</span>
          <input
            className="form-input"
            value={title}
            disabled={archived || busy}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
          />
        </label>
        <div className="mock-exam-admin-meta">
          <StatusPill status={exam.status} />
          <span className="admin-muted">
            {exam.attempt_count} {exam.attempt_count === 1 ? "attempt" : "attempts"}
          </span>
        </div>
      </div>

      <div className="admin-form-grid">
        {exam.slots.map((slot) => {
          const options = publishedByModule[slot.module];
          const current = slot.test_id && !options.some((t) => t.id === slot.test_id);
          return (
            <label key={slot.module} className="admin-field">
              <span>{MODULE_LABELS[slot.module]}</span>
              <select
                className="form-input"
                value={slot.test_id ?? ""}
                disabled={archived || busy}
                onChange={(e) => void setSlot(slot.module, e.target.value)}
              >
                <option value="">Choose a published test</option>
                {current && (
                  <option value={slot.test_id!}>
                    {slot.test_title} ({slot.test_status})
                  </option>
                )}
                {options.map((test) => (
                  <option key={test.id} value={test.id}>
                    {test.title}
                    {test.duration_minutes ? ` · ${test.duration_minutes} min` : ""}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>

      {exam.problems.length > 0 && !archived && (
        <div className="info-banner mock-exam-problems">
          <AlertTriangle size={16} aria-hidden="true" />
          <ul>
            {exam.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      {message && (
        <div className={`form-banner form-banner-${message.kind}`} role={message.kind === "error" ? "alert" : "status"}>
          {message.text}
          {message.problems && message.problems.length > 0 && (
            <ul>
              {message.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="admin-actions">
        {exam.status === "draft" && (
          <button
            type="button"
            className="button button-primary button-sm"
            disabled={busy || exam.problems.length > 0}
            onClick={() => void run(() => api.post<AdminMockExam>(`/admin/mock-exams/${exam.id}/publish`), "Published. Students can take it now.")}
          >
            <Send size={14} aria-hidden="true" /> Publish
          </button>
        )}
        {exam.status !== "archived" && (
          <button
            type="button"
            className="button button-secondary button-sm"
            disabled={busy}
            onClick={() => void run(() => api.post<AdminMockExam>(`/admin/mock-exams/${exam.id}/archive`), "Archived. Students no longer see it.")}
          >
            <Archive size={14} aria-hidden="true" /> Archive
          </button>
        )}
        {archived && (
          <button
            type="button"
            className="button button-secondary button-sm"
            disabled={busy}
            onClick={() => void run(() => api.post<AdminMockExam>(`/admin/mock-exams/${exam.id}/restore`), "Restored as a draft.")}
          >
            <RotateCcw size={14} aria-hidden="true" /> Restore
          </button>
        )}
        {exam.status !== "published" && exam.attempt_count === 0 && (
          <button type="button" className="button button-secondary button-sm" disabled={busy} onClick={remove}>
            <Trash2 size={14} aria-hidden="true" /> Delete
          </button>
        )}
      </div>
    </section>
  );
}
