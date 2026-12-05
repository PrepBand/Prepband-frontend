// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/supabaseClient", async () => ({ supabase: (await import("./supabaseMock")).supabaseMock }));
vi.mock("../lib/AuthProvider", () => ({ useAuth: () => ({ session: { user: { id: "u1", email: "a@example.test" } }, loading: false }) }));
vi.mock("../lib/useIsAdmin", () => ({ useIsAdmin: () => ({ isAdmin: true, loading: false }) }));
vi.mock("../lib/useProfile", () => ({ useProfile: () => ({ loading: false, profile: null, studyGoal: null, targetScores: null }) }));

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("../lib/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/apiClient")>()),
  api: apiMock,
}));

const { axeViolations, renderAt } = await import("./helpers");
const { MockTestsPage } = await import("../pages/MockTestsPage");
const { AdminMockExamsPage } = await import("../pages/admin/AdminMockExamsPage");

const MODULES = ["listening", "reading", "writing", "speaking"] as const;

const exam = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  title,
  modules: MODULES.map((module) => ({ module, test_id: `${id}-${module}`, test_title: `${module} test`, duration_minutes: 30 })),
  total_minutes: 120,
  completed_count: 0,
  open_mock_id: null,
  last_completed_mock_id: null,
  ...extra,
});

beforeEach(() => {
  for (const fn of Object.values(apiMock)) fn.mockReset();
});
afterEach(() => cleanup());

describe("Mock tests page", () => {
  it("lists mock exams with their four sections and starts one", async () => {
    apiMock.get.mockImplementation(async (path: string) =>
      path === "/mock-exams" ? [exam("e1", "Mock Exam 1", { completed_count: 1, last_completed_mock_id: "m0" }), exam("e2", "Mock Exam 2")] : [],
    );
    apiMock.post.mockResolvedValue({ id: "m9" });
    const { container } = renderAt(<MockTestsPage />, "/app/mock-tests");

    expect(await screen.findByRole("heading", { name: "Mock Exam 1" })).toBeTruthy();
    expect(screen.getByText("Taken 1 time")).toBeTruthy();
    expect(screen.getAllByText(/About 2 h in total/)).toHaveLength(2);
    expect(screen.getByRole("link", { name: "View your latest results" }).getAttribute("href")).toBe("/app/full-mock/m0");
    // No single-section mocks and no track choice any more.
    expect(screen.queryByText(/Single-section/i)).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(await axeViolations(container)).toEqual([]);

    fireEvent.click(screen.getAllByRole("button", { name: /Start/ })[0]);
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith("/mocks", { mock_exam_id: "e2" }));
  });

  it("offers to continue an open mock and blocks starting another", async () => {
    const open = { id: "m1", status: "in_progress", mock_exam_id: "e1", mock_exam_title: "Mock Exam 1", completed_modules: 2, next_module: "writing", started_at: "2026-11-26T09:00:00Z" };
    apiMock.get.mockImplementation(async (path: string) =>
      path === "/mock-exams" ? [exam("e1", "Mock Exam 1", { open_mock_id: "m1" }), exam("e2", "Mock Exam 2")] : [open],
    );
    renderAt(<MockTestsPage />, "/app/mock-tests");

    expect(await screen.findByText(/Mock Exam 1 is in progress/)).toBeTruthy();
    expect(screen.getByText(/2 of 4 sections done · Writing is next/)).toBeTruthy();
    expect((screen.getByRole("button", { name: /Start/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Finish or end your current mock first.")).toBeTruthy();
  });

  it("says so when there are no mock exams yet", async () => {
    apiMock.get.mockResolvedValue([]);
    renderAt(<MockTestsPage />, "/app/mock-tests");
    expect(await screen.findByText("No mock exams yet.")).toBeTruthy();
  });
});

describe("Admin mock exams", () => {
  const slots = (filled: boolean) =>
    MODULES.map((module) => ({
      module,
      test_id: filled ? `t-${module}` : null,
      test_title: filled ? `${module} test` : null,
      test_status: filled ? "published" : null,
    }));
  const adminExam = (filled: boolean) => ({
    id: "x1",
    title: "Mock Exam 1",
    status: "draft",
    display_order: 0,
    source: "manual",
    slots: slots(filled),
    problems: filled ? [] : ["Choose a Listening test."],
    attempt_count: 0,
    created_at: "2026-11-26T09:00:00Z",
    updated_at: "2026-11-26T09:00:00Z",
    published_at: null,
  });
  const tests = MODULES.map((module) => ({
    id: `t-${module}`,
    title: `${module} test`,
    module,
    track: "general",
    kind: "mock",
    difficulty: null,
    duration_minutes: 30,
    status: "published",
    current_version_id: "v",
    created_at: "2026-11-26T09:00:00Z",
    updated_at: "2026-11-26T09:00:00Z",
  }));

  it("fills a slot from published tests and publishes once complete", async () => {
    apiMock.get.mockImplementation(async (path: string) => (path === "/admin/mock-exams" ? [adminExam(false)] : tests));
    apiMock.patch.mockResolvedValue(adminExam(true));
    apiMock.post.mockResolvedValue({ ...adminExam(true), status: "published", published_at: "2026-11-26T10:00:00Z" });
    const { container } = renderAt(<AdminMockExamsPage />, "/admin/mock-exams");

    expect(await screen.findByText("Choose a Listening test.")).toBeTruthy();
    expect((screen.getByRole("button", { name: /Publish/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(await axeViolations(container)).toEqual([]);

    fireEvent.change(screen.getByRole("combobox", { name: "Listening" }), { target: { value: "t-listening" } });
    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith("/admin/mock-exams/x1", { listening_test_id: "t-listening" }));
    await waitFor(() => expect((screen.getByRole("button", { name: /Publish/ }) as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(screen.getByRole("button", { name: /Publish/ }));
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith("/admin/mock-exams/x1/publish"));
    expect(await screen.findByText(/Students can take it now/)).toBeTruthy();
  });

  it("creates a new mock exam", async () => {
    apiMock.get.mockImplementation(async (path: string) => (path === "/admin/mock-exams" ? [] : tests));
    apiMock.post.mockResolvedValue({ ...adminExam(false), id: "x2", title: "Mock Exam 2" });
    renderAt(<AdminMockExamsPage />, "/admin/mock-exams");

    fireEvent.change(await screen.findByPlaceholderText("e.g. Mock Exam 2"), { target: { value: "Mock Exam 2" } });
    fireEvent.click(screen.getByRole("button", { name: /Create/ }));
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith("/admin/mock-exams", { title: "Mock Exam 2" }));
    expect(await screen.findByDisplayValue("Mock Exam 2")).toBeTruthy();
  });
});

describe("Estimated Writing band", () => {
  it("shows the band, each task's criteria and the notes", async () => {
    const { AttemptResults } = await import("../components/engine/AttemptResults");
    const criteria = { task: 5, coherence: 6.5, lexical: 6, grammar: 5.5 };
    const results = {
      id: "a1",
      test_version_id: "v1",
      status: "submitted",
      mode: "exam",
      started_at: "2026-11-26T09:00:00Z",
      expires_at: null,
      submitted_at: "2026-11-26T10:00:00Z",
      raw_score: null,
      max_score: null,
      estimated_band: 5.5,
      assessment_status: "estimated",
      score_details: {
        method: "rules-v1",
        band: 5.5,
        tasks: [
          { task_number: 1, word_count: 160, band: 6, criteria, notes: [] },
          { task_number: 2, word_count: 200, band: 5.5, criteria, notes: ["200 words, below the 250 needed: this limits the task score."] },
        ],
      },
      module: "writing",
      questions: [],
      media_transcripts: [],
      writing: [],
      speaking: [],
      self_review: null,
    } as const;
    const { container } = renderAt(<AttemptResults results={results as never} />);
    expect(screen.getByRole("heading", { name: "Estimated band" })).toBeTruthy();
    expect(screen.getByText("5.5", { selector: ".estimated-band-value" })).toBeTruthy();
    expect(screen.getByText(/counts twice/)).toBeTruthy();
    expect(screen.getAllByRole("rowheader", { name: "Coherence and cohesion" })).toHaveLength(2);
    expect(screen.getByText(/below the 250 needed/)).toBeTruthy();
    expect(screen.queryByText(/Not assessed:/)).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });
});
