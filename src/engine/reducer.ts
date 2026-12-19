import { addMissingPoints } from "./checklist";
import { findVagueWords } from "./lexicon";
import { PointSchema, QuestionSchema } from "./schemas";
import { validateTasks } from "./tasks";
import type { Brief, BuddyMessage, Mode, Point, Question, Status, Task, TeamMember } from "./types";
import { normalise, verifyPoints } from "./verify";
import { followUpDepth, migrateBrief, validateBrief } from "./validate";
export { followUpDepth } from "./validate";

export type Action = { base?: Brief } & (
  | { type: "LOAD"; brief: Brief }
  | { type: "RESET"; brief: Brief }
  | {
      type: "LOAD_EXTRACTION";
      request: string;
      intake: Brief["intake"];
      points: Point[];
    }
  | { type: "ADD_QUESTION"; question: Question }
  | { type: "ANSWER_QUESTION"; questionId: string; answer: string; at: string }
  | { type: "ASK_CLIENT"; questionId: string }
  | { type: "EDIT_POINT"; pointId: string; text: string }
  | {
      type: "UPDATE_POINT";
      pointId: string;
      patch: Partial<Pick<Point, "text" | "kind" | "priority" | "mode">>;
    }
  | { type: "SET_STATUS"; pointId: string; status: Status }
  | { type: "READBACK_CORRECTION"; pointId: string; text: string }
  | { type: "CLEAR_READBACK_CORRECTION"; pointId: string }
  | { type: "APPROVE_READBACK" }
  | { type: "SET_TEAM"; team: TeamMember[] }
  | { type: "SET_TASKS"; tasks: Task[] }
  | { type: "REASSIGN_TASK"; taskId: string; ownerId: string | null }
  | { type: "SET_MODE"; pointId: string; mode: Mode }
  | { type: "UPDATE_INTAKE"; intake: Brief["intake"] }
  | { type: "READBACK_APPROVE"; base: Brief }
  | { type: "APPEND_BUDDY_MESSAGE"; message: BuddyMessage }
  | { type: "DISMISS_BUDDY_ACTION"; messageId: string; actionId: string }
  | { type: "CLEAR_BUDDY_CHAT" }
  | {
      type: "CONFIRM_BUDDY_ACTION";
      messageId: string;
      actionId: string;
      questionId?: string;
      editedText?: string;
    }
  | { type: "UPDATE_TASK_PLAN"; taskId: string; estimateHours?: number; dependsOn?: string[] }
  | { type: "SET_PLAN_START_DATE"; planStartDate?: string }
);
export type BriefAction = Action;

export type ChangeSummary = {
  pointId: string;
  statusBefore: Status;
  statusAfter: Status;
  clarityBefore: number;
  clarityAfter: number;
  changed: boolean;
};

/** Summarize a transition without exposing private answers or request text. */
export function diffBriefs(
  before: Brief,
  after: Brief,
  pointId: string
): ChangeSummary {
  const bPoint = before.points.find((p) => p.id === pointId);
  const aPoint = after.points.find((p) => p.id === pointId);
  const statusBefore: Status = bPoint?.status ?? "missing";
  const statusAfter: Status = aPoint?.status ?? "missing";
  return {
    pointId,
    statusBefore,
    statusAfter,
    clarityBefore: before.clarity,
    clarityAfter: after.clarity,
    changed:
      statusBefore !== statusAfter || before.clarity !== after.clarity,
  };
}

type Result = { ok: true; brief: Brief } | { ok: false; code: string };
const fail = (code: string): Result => ({ ok: false, code });

function changedPoint(state: Brief, id: string, change: (p: Point) => Point): Brief {
  return { ...state, points: state.points.map(p => p.id === id ? change(p) : p) };
}

function recordAnswer(state: Brief, q: Question, answer: string, at: string): Brief {
  const questions = state.questions.map(item => item.id === q.id ? { ...item, answer, answeredAt: at } : item);
  const value = normalise(answer);
  const updated = changedPoint({ ...state, questions }, q.pointId, p => {
    if (q.type === "lock_or_flex") {
      // Free text counts too ("Lock it: 3000 fixed", "flexible"); a lone flex word wins ties by order.
      const lock = /\b(lock|locked|fixed|firm)\b/.test(value);
      const flex = /\b(flex|flexible)\b/.test(value);
      if (lock !== flex) return { ...p, mode: lock ? "lock" : "flex" };
    }
    const cut = q.type === "cut" && value === "cut it";
    const uncertain = /^(not sure|i don't know|don't know|dont know|skip|ask the client|i'll decide later)$|\b(maybe|depends|probably)\b/.test(value);
    const oldNumber = p.evidence?.quote.match(/\d[\d,.]*/)?.[0];
    const newNumber = value.match(/\d[\d,.]*/)?.[0];
    const conflict = (p.kind === "budget" || p.kind === "date") &&
      oldNumber && newNumber && oldNumber !== newNumber;
    const bareReply = /^(yes|no)$/.test(value) && (q.type !== "cut" ||
      /\b(and|or)\b/i.test(q.text) || !normalise(q.text).includes(normalise(p.text)));
    if (uncertain || bareReply || conflict || !/[\p{L}\p{N}]/u.test(value)) {
      return { ...p, status: p.status === "on_hold" ? "on_hold" : "unclear" };
    }
    const text = cut || q.type === "cut" ? p.text : p.text + " — " + answer.trim();
    return {
      ...p, text, owner: "me", status: "confirmed", vagueWords: findVagueWords(answer),
      ...(cut ? { priority: "nice" as const, kind: "out_of_scope" as const } : {}),
      evidence: { source: q.askedTo === "client" ? "client" : "answer", quote: answer, questionId: q.id },
    };
  });
  const target = updated.points.find(p => p.id === q.pointId)!;
  // Never re-ask forever: after 3 answered questions on one point it is handed to the client.
  const answeredOnPoint = questions.filter(item => item.pointId === q.pointId && item.answer?.trim()).length;
  if ((target.status === "unclear" || target.status === "missing") &&
      (value === "ask the client" || followUpDepth(questions, q.pointId) >= 2 || answeredOnPoint >= 3)) {
    return changedPoint(updated, q.pointId, p => ({ ...p, owner: "client", status: "on_hold" }));
  }
  return updated;
}

/** Apply one guarded action, retaining the current object on a no-op. */
export function tryApplyAction(state: Brief, action: Action, now = state.updatedAt): Result {
  if (action.base && action.base !== state) return fail("STALE_ACTION");
  const unchanged: Result = { ok: true, brief: state };
  let next: Brief;
  let material = true;
  if ("pointId" in action && !state.points.some(p => p.id === action.pointId)) return fail("POINT_NOT_FOUND");
  switch (action.type) {
    case "RESET":
    case "LOAD": {
      const migrated = migrateBrief(action.brief, { untrustedImport: true });
      const brief = migrated ? validateBrief(migrated) : null;
      return brief ? { ok: true, brief } : fail("INVALID_BRIEF");
    }
    case "LOAD_EXTRACTION": {
      const same = state.request === action.request;
      if (state.request && !same && !action.base) return fail("STALE_ACTION");
      const parsed = PointSchema.array().safeParse(action.points);
      if (!parsed.success || !validateTasks([], parsed.data, []).validGraph) return fail("INVALID_EXTRACTION");
      // A matching substring establishes the source. Review confirms the interpretation.
      const points: Point[] = verifyPoints(parsed.data, action.request, []).map(p => ({
        ...p, editedByUser: false, status: p.status === "confirmed" ? "unclear" : p.status,
      }));
      // A retried extraction must not replace a human's interpretation or answers.
      if (same) {
        const retained = new Map(state.points.filter(p => p.editedByUser || p.mode !== "unset" ||
          state.readback.corrections.some(c => c.pointId === p.id) ||
          state.questions.some(q => q.pointId === p.id)).map(p => [p.id, p]));
        for (const [id, old] of retained) {
          const i = points.findIndex(p => p.id === id);
          if (i === -1) points.push(old);
          else points[i] = old;
        }
      }
      next = addMissingPoints({ ...state, request: action.request, intake: action.intake, points,
        questions: same ? state.questions : [], tasks: same ? state.tasks : [],
        readback: { status: "draft", corrections: same ? state.readback.corrections : [] } });
      break;
    }
    case "ADD_QUESTION": {
      const q = action.question;
      if (!QuestionSchema.safeParse(q).success || q.answer !== undefined || q.answeredAt !== undefined ||
          !state.points.some(p => p.id === q.pointId) || state.questions.some(other => other.id === q.id)) {
        return fail("INVALID_QUESTION");
      }
      const prior = state.questions.filter(item => item.pointId === q.pointId).at(-1);
      if (prior && !prior.answer) return fail("QUESTION_PENDING");
      if (q.type === "follow_up" && (!prior?.answer || followUpDepth(state.questions, q.pointId) >= 2)) {
        return fail("INVALID_FOLLOW_UP");
      }
      next = { ...state, questions: [...state.questions, q] };
      material = false;
      break;
    }
    case "ANSWER_QUESTION":
    case "ASK_CLIENT": {
      const q = state.questions.find(item => item.id === action.questionId);
      if (!q || q.answer !== undefined) return fail("QUESTION_NOT_OPEN");
      if (action.type === "ANSWER_QUESTION") {
        if (!action.answer.trim()) return fail("EMPTY_ANSWER");
        now = action.at;
        next = recordAnswer(state, q, action.answer, now);
      } else {
        if (q.askedTo === "client") return unchanged;
        next = changedPoint({ ...state, questions: state.questions.map(item =>
          item.id === q.id ? { ...item, askedTo: "client" } : item) },
          q.pointId, p => ({ ...p, status: "on_hold", owner: "client" }));
      }
      break;
    }
    case "EDIT_POINT":
    case "SET_MODE":
    case "UPDATE_POINT": {
      const patch = action.type === "EDIT_POINT" ? { text: action.text }
        : action.type === "SET_MODE" ? { mode: action.mode } : action.patch;
      if (Object.keys(patch).some(k => !["text","kind","priority","mode"].includes(k)) ||
          (patch.text !== undefined && !patch.text.trim())) return fail("INVALID_EDIT");
      const current = state.points.find(p => p.id === action.pointId)!;
      const edited = { ...current, ...patch };
      const content = edited.text !== current.text || edited.kind !== current.kind;
      if (!content && edited.mode === current.mode && edited.priority === current.priority) return unchanged;
      next = changedPoint(state, action.pointId, () => ({
        ...edited, editedByUser: true,
        ...(content ? { evidence: null, status: "unclear" as const, vagueWords: findVagueWords(edited.text) } : {}),
      }));
      break;
    }
    case "SET_STATUS": {
      const p = state.points.find(item => item.id === action.pointId)!;
      if (p.status === action.status) return unchanged;
      if (action.status === "on_hold" || (action.status === "confirmed" &&
          (!p.evidence || state.readback.corrections.some(c => c.pointId === p.id)))) return fail("REVIEW_REQUIRED");
      next = changedPoint(state, action.pointId, item => ({ ...item, status: action.status, editedByUser: true }));
      break;
    }
    case "READBACK_CORRECTION":
    case "CLEAR_READBACK_CORRECTION": {
      const corrections = state.readback.corrections.filter(c => c.pointId !== action.pointId);
      next = state;
      if (action.type === "READBACK_CORRECTION") {
        if (!action.text.trim()) return fail("EMPTY_CORRECTION");
        corrections.push({ pointId: action.pointId, text: action.text });
        next = changedPoint(state, action.pointId, p => ({ ...p, evidence: null, status: "unclear" }));
      } else if (corrections.length === state.readback.corrections.length) return unchanged;
      next = { ...next, readback: { status: "draft", corrections } };
      break;
    }
    case "READBACK_APPROVE":
    case "APPROVE_READBACK":
      if (state.readback.corrections.length || !state.points.length) return fail("REVIEW_REQUIRED");
      if (state.readback.status === "approved") return unchanged;
      next = { ...state, readback: { ...state.readback, status: "approved" } };
      material = false;
      break;
    case "SET_TEAM": {
      const members = new Set(action.team.map(m => m.id));
      next = { ...state, team: action.team, tasks: state.tasks.map(t =>
        t.ownerId !== null && !members.has(t.ownerId) ? { ...t, ownerId: null,
          reason: t.onHold ? t.reason : "Owner removed" } : t) };
      material = false;
      break;
    }
    case "SET_TASKS": {
      const report = validateTasks(action.tasks, state.points, state.team);
      if (report.rejected.length) return fail("INVALID_TASKS");
      next = { ...state, tasks: report.tasks };
      material = false;
      break;
    }
    case "REASSIGN_TASK":
      if (!state.tasks.some(t => t.id === action.taskId)) return fail("TASK_NOT_FOUND");
      next = { ...state, tasks: state.tasks.map(t =>
        t.id === action.taskId ? { ...t, ownerId: action.ownerId } : t) };
      material = false;
      break;
    case "UPDATE_INTAKE": {
      const intake = {
        who: action.intake.who.trim(),
        action: action.intake.action.trim(),
        byWhen: action.intake.byWhen.trim(),
      };
      if (
        intake.who === state.intake.who &&
        intake.action === state.intake.action &&
        intake.byWhen === state.intake.byWhen
      ) {
        return unchanged;
      }
      next = { ...state, intake };
      material = false;
      break;
    }
    case "APPEND_BUDDY_MESSAGE": {
      const buddyChat = [...state.buddyChat, action.message].slice(-100);
      next = { ...state, buddyChat };
      material = false;
      break;
    }
    case "DISMISS_BUDDY_ACTION": {
      const buddyChat = state.buddyChat.map((m) =>
        m.id === action.messageId && m.suggestedActions
          ? {
              ...m,
              suggestedActions: m.suggestedActions.map((a) =>
                a.id === action.actionId && a.status === "pending"
                  ? { ...a, status: "dismissed" as const }
                  : a
              ),
            }
          : m
      );
      next = { ...state, buddyChat };
      material = false;
      break;
    }
    case "CLEAR_BUDDY_CHAT": {
      if (state.buddyChat.length === 0) return unchanged;
      next = { ...state, buddyChat: [] };
      material = false;
      break;
    }
    case "CONFIRM_BUDDY_ACTION": {
      const msg = state.buddyChat.find((m) => m.id === action.messageId);
      const act = msg?.suggestedActions?.find((a) => a.id === action.actionId);
      if (!act || act.status !== "pending") return fail("ACTION_NOT_PENDING");
      if (!state.points.some((p) => p.id === act.pointId)) return fail("POINT_NOT_FOUND");
      const text = (action.editedText ?? act.text).trim();
      if (!text) return fail("EMPTY_TEXT");

      let updated = state;
      if (act.kind === "add_client_question") {
        const openQ = state.questions.find((q) => q.pointId === act.pointId && q.answer === undefined);
        if (openQ) {
          updated = changedPoint(
            {
              ...state,
              questions: state.questions.map((q) =>
                q.id === openQ.id
                  ? { ...q, askedTo: "client" as const, text: action.editedText !== undefined ? text : q.text }
                  : q
              ),
            },
            act.pointId,
            (p) => ({ ...p, status: "on_hold", owner: "client" })
          );
        } else {
          const openClientCount = state.questions.filter(
            (q) => q.askedTo === "client" && q.answer === undefined
          ).length;
          if (openClientCount >= 7) return fail("CLIENT_QUESTIONS_FULL");
          if (!action.questionId?.trim()) return fail("MISSING_QUESTION_ID");
          const newQ: Question = {
            id: action.questionId,
            pointId: act.pointId,
            type: "pin_down",
            text,
            why: act.label || "Requested via Advisor Buddy",
            quickReplies: [],
            askedTo: "client",
          };
          updated = changedPoint(
            { ...state, questions: [...state.questions, newQ] },
            act.pointId,
            (p) => ({ ...p, status: "on_hold", owner: "client" })
          );
        }
      } else {
        const corrections = state.readback.corrections.filter((c) => c.pointId !== act.pointId);
        corrections.push({ pointId: act.pointId, text });
        updated = changedPoint(state, act.pointId, (p) => ({ ...p, evidence: null, status: "unclear" }));
        updated = { ...updated, readback: { status: "draft", corrections } };
      }

      const buddyChat = updated.buddyChat.map((m) =>
        m.id === action.messageId && m.suggestedActions
          ? {
              ...m,
              suggestedActions: m.suggestedActions.map((a) =>
                a.id === action.actionId ? { ...a, status: "confirmed" as const } : a
              ),
            }
          : m
      );
      next = { ...updated, buddyChat };
      break;
    }
    case "UPDATE_TASK_PLAN": {
      const task = state.tasks.find((t) => t.id === action.taskId);
      if (!task) return fail("TASK_NOT_FOUND");
      const taskIds = new Set(state.tasks.map((t) => t.id));
      if (action.dependsOn?.some((dep) => dep === action.taskId || !taskIds.has(dep))) {
        return fail("INVALID_DEPENDENCY");
      }
      next = {
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === action.taskId
            ? {
                ...t,
                ...(action.estimateHours !== undefined ? { estimateHours: action.estimateHours } : {}),
                ...(action.dependsOn !== undefined ? { dependsOn: action.dependsOn } : {}),
              }
            : t
        ),
      };
      material = false;
      break;
    }
    case "SET_PLAN_START_DATE": {
      next = { ...state, planStartDate: action.planStartDate };
      material = false;
      break;
    }
  }
  if (material) next = { ...next, readback: { ...next.readback, status: "draft" } };
  const brief = validateBrief({ ...next, updatedAt: now });
  if (!brief) return fail("INVALID_BRIEF");
  if (action.type === "SET_STATUS" && brief.points.find(p => p.id === action.pointId)?.status !== action.status) {
    return fail("REVIEW_REQUIRED");
  }
  return { ok: true, brief };
}

/** React-compatible transition. Invalid actions preserve the exact previous snapshot. */
export function reducer(state: Brief, action: Action, now?: string): Brief {
  const result = tryApplyAction(state, action, now);
  return result.ok ? result.brief : state;
}

export { reducer as briefReducer };
