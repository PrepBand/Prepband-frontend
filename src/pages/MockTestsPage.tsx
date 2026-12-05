import { useEffect, useState } from "react";
import { ArrowRight, Clock3, FileText, Loader2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { DashboardSidebar } from "../components/dashboard/DashboardSidebar";
import { DashboardTopbar } from "../components/dashboard/DashboardTopbar";
import { SKILL_META } from "../data/practice";
import { api, describeError } from "../lib/apiClient";
import type { MockExamOut, MockOut } from "../lib/attemptTypes";
import { formatDate } from "../lib/fullMock";
import { useDashboardTheme } from "../lib/useDashboardTheme";

const MOCK_STATUS_LABEL: Record<MockOut["status"], string> = {
  in_progress: "In progress",
  completed: "Completed",
  abandoned: "Ended early",
};

function formatDuration(minutes: number | null): string | null {
  if (minutes == null) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/**
 * Students take full mock exams only (2026-11-26): each one is a bundle of
 * Listening, Reading, Writing and Speaking, taken in order in exam mode,
 * that ends in combined results and a certificate.
 */
export function MockTestsPage() {
  const { theme } = useDashboardTheme();
  const navigate = useNavigate();

  const [exams, setExams] = useState<MockExamOut[] | null>(null);
  const [mocks, setMocks] = useState<MockOut[] | null>(null);
  const [error, setError] = useState("");
  const [startingId, setStartingId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.get<MockExamOut[]>("/mock-exams"), api.get<MockOut[]>("/mocks")])
      .then(([examList, mockList]) => {
        setExams(examList);
        setMocks(mockList);
      })
      .catch((err) => setError(describeError(err, "Couldn't load your mock exams.")));
  }, []);

  const openMock = mocks?.find((mock) => mock.status === "in_progress") ?? null;
  const pastMocks = (mocks ?? []).filter((mock) => mock.status !== "in_progress");

  const startExam = async (examId: string) => {
    setStartingId(examId);
    setError("");
    try {
      const mock = await api.post<MockOut>("/mocks", { mock_exam_id: examId });
      navigate(`/app/full-mock/${mock.id}`);
    } catch (err) {
      setError(describeError(err, "Couldn't start the mock exam."));
      setStartingId(null);
    }
  };

  const loading = exams === null && !error;

  return (
    <div className="dashboard-shell" data-theme={theme}>
      <DashboardSidebar />
      <div className="dashboard-content">
        <DashboardTopbar label="Mock tests" />

        <main className="dashboard-main dashboard-main-shell">
          <div className="page-heading">
            <h1>Take a full mock exam.</h1>
            <p>
              Each mock exam has all four sections, Listening, Reading, Writing and Speaking, taken in order and timed in exam
              mode. Finish all four to see your band scores and get an unofficial practice certificate.
            </p>
          </div>

          {error && (
            <p className="form-banner form-banner-error form-banner-text" role="alert">
              {error}
            </p>
          )}

          {loading && (
            <p className="auth-status-row">
              <Loader2 size={16} className="spin" aria-hidden="true" /> Loading mock exams…
            </p>
          )}

          {openMock && (
            <section className="dashboard-card full-mock-card" aria-labelledby="open-mock-heading">
              <div className="full-mock-resume">
                <div>
                  <h2 id="open-mock-heading">{openMock.mock_exam_title ?? "Your full mock"} is in progress.</h2>
                  <p className="admin-muted">
                    {openMock.completed_modules} of 4 sections done
                    {openMock.next_module ? ` · ${SKILL_META[openMock.next_module].label} is next` : ""}.
                  </p>
                </div>
                <Link className="button button-primary" to={`/app/full-mock/${openMock.id}`}>
                  Continue <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </section>
          )}

          {exams !== null && exams.length === 0 && (
            <div className="dashboard-card stage-card">
              <span className="stage-icon">
                <FileText size={26} aria-hidden="true" />
              </span>
              <h2>No mock exams yet.</h2>
              <p>New mock exams are on their way. Check back soon.</p>
            </div>
          )}

          {exams !== null && exams.length > 0 && (
            <div className="practice-grid mock-exam-grid">
              {exams.map((exam) => {
                const isOpen = openMock?.mock_exam_id === exam.id;
                const blocked = openMock !== null && !isOpen;
                const duration = formatDuration(exam.total_minutes);
                return (
                  <article key={exam.id} className="dashboard-card practice-card mock-exam-card" aria-labelledby={`exam-${exam.id}`}>
                    <div className="practice-card-head">
                      <span className="practice-tag lilac">Full mock</span>
                      {exam.completed_count > 0 && (
                        <span className="practice-level">
                          Taken {exam.completed_count} {exam.completed_count === 1 ? "time" : "times"}
                        </span>
                      )}
                    </div>
                    <h3 id={`exam-${exam.id}`}>{exam.title}</h3>
                    <ul className="mock-exam-modules">
                      {exam.modules.map((module) => {
                        const Icon = SKILL_META[module.module].icon;
                        return (
                          <li key={module.module}>
                            <Icon size={15} aria-hidden="true" /> {SKILL_META[module.module].label}
                            {module.duration_minutes != null && <span>{module.duration_minutes} min</span>}
                          </li>
                        );
                      })}
                    </ul>
                    {duration && (
                      <div className="practice-meta">
                        <span>
                          <Clock3 size={14} aria-hidden="true" /> About {duration} in total
                        </span>
                      </div>
                    )}
                    {isOpen ? (
                      <Link className="button button-primary practice-cta" to={`/app/full-mock/${openMock.id}`}>
                        Continue <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="button button-primary practice-cta"
                        onClick={() => void startExam(exam.id)}
                        disabled={blocked || startingId !== null}
                      >
                        {startingId === exam.id ? "Starting…" : exam.completed_count > 0 ? "Take again" : "Start"}
                        <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    )}
                    {blocked && <p className="admin-muted mock-exam-note">Finish or end your current mock first.</p>}
                    {exam.last_completed_mock_id && (
                      <Link className="mock-exam-results-link" to={`/app/full-mock/${exam.last_completed_mock_id}`}>
                        View your latest results
                      </Link>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {pastMocks.length > 0 && (
            <section className="dashboard-card full-mock-card full-mock-history" aria-labelledby="past-mocks-heading">
              <h2 id="past-mocks-heading">Your past mock exams</h2>
              <ul>
                {pastMocks.map((mock) => (
                  <li key={mock.id}>
                    <span>
                      {mock.mock_exam_title ?? "Full mock"} · {formatDate(mock.started_at)} · {MOCK_STATUS_LABEL[mock.status]}
                    </span>
                    <Link to={`/app/full-mock/${mock.id}`}>{mock.status === "completed" ? "View results" : "View"}</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
