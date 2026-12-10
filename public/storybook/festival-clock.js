"use strict";

const festivalDailyLimit = 30 * 60 * 1000;
const studyDayLength = 24 * 60 * 60 * 1000;
const seoulOffset = 9 * 60 * 60 * 1000;
const screenLease = 3000;

function studyDay(now) {
  return Math.floor((now + seoulOffset) / studyDayLength);
}

function endOfStudyDay(day) {
  return (day + 1) * studyDayLength - seoulOffset;
}

function freshStudyDay(day, paperAvailable = false) {
  return { day, subject: null, used: 0, active: null, paused: false, paperAvailable };
}

function migrateStudyClock(saved, now) {
  if (!saved || Object.hasOwn(saved, "active")) return saved;
  const { owner, checkedAt, paperStartedAt, ...rest } = saved;
  const current = {
    ...freshStudyDay(saved.day, Boolean(saved.paperAvailable)), ...rest,
    used: Math.max(0, Math.min(saved.used ?? 0, festivalDailyLimit)),
  };
  current.subject ??= paperStartedAt != null ? "korean"
    : current.used || owner || current.paused ? "math" : null;
  if (current.subject === "korean" && Number.isFinite(paperStartedAt)) {
    current.active = {
      kind: "paper", id: `paper-v1-${saved.day}-${paperStartedAt}`, startedAt: paperStartedAt,
      endsAt: Math.min(endOfStudyDay(saved.day), paperStartedAt + festivalDailyLimit - current.used),
    };
  } else if (owner && Number.isFinite(checkedAt) && now - checkedAt < screenLease) {
    current.active = { kind: "screen", id: `screen-v1-${owner}`, tabId: owner, checkedAt };
  }
  return expireActivity(current, now);
}

function expireActivity(current, now) {
  const active = current.active;
  if (!active) return current;
  if (active.kind === "paper" && now >= active.endsAt) {
    return { ...current, active: null, used: Math.min(festivalDailyLimit,
      current.used + Math.max(0, active.endsAt - active.startedAt)) };
  }
  if (active.kind === "screen" && now >= Math.min(endOfStudyDay(current.day), active.checkedAt + screenLease)) {
    return { ...current, active: null };
  }
  return current;
}

function studyDayState(saved, now) {
  const current = migrateStudyClock(saved, now);
  const day = studyDay(now);
  if (!current || current.day < day) return freshStudyDay(day, Boolean(current?.paperAvailable));
  return expireActivity(current, now);
}

function studyRemaining(current, now) {
  const runningPaper = current.active?.kind === "paper" ? Math.max(0,
    Math.min(now, current.active.endsAt) - current.active.startedAt) : 0;
  return Math.max(0, festivalDailyLimit - current.used - runningPaper);
}

function changeStudyClock(saved, command, now) {
  const day = studyDay(now);
  const current = studyDayState(saved, now);
  if (saved?.day > day) return { clock: saved, status: "date" };
  if (command.type === "read") return { clock: saved, status: "ready" };

  if (command.type === "start") {
    if (command.kind === "screen" && !command.visible) return { clock: saved, status: "hidden" };
    if (current.subject && current.subject !== command.subject) return { clock: saved, status: "subject" };
    if (current.active) return { clock: saved, status: "busy" };
    if (current.used >= festivalDailyLimit) return { clock: current, status: "limit" };
    const active = command.kind === "paper"
      ? { kind: "paper", id: command.id, startedAt: now, endsAt: Math.min(endOfStudyDay(day), now + festivalDailyLimit - current.used) }
      : { kind: "screen", id: command.id, tabId: command.tabId, startedAt: now, checkedAt: now };
    return {
      status: "ok", clock: {
        ...current, active, subject: command.subject, paused: false,
        paperAvailable: current.paperAvailable || command.kind === "paper",
      },
    };
  }

  // Requests from a previous day or a tab that lost its activity cannot open another one.
  if (command.day !== day || saved?.day !== day) return { clock: saved, status: "expired" };
  const active = current.active;
  if (!active || active.id !== command.id || current.subject !== command.subject ||
      (active.kind === "screen" && active.tabId !== command.tabId)) {
    return { clock: current, status: current.used >= festivalDailyLimit ? "limit" : "expired" };
  }
  if (active.kind === "paper") {
    if (command.type !== "stop") return { clock: current, status: "busy" };
    return {
      status: "ok",
      clock: { ...current, active: null, paused: true, used: festivalDailyLimit - studyRemaining(current, now) },
    };
  }

  const elapsed = Math.max(0, now - active.checkedAt);
  const used = Math.min(festivalDailyLimit, current.used + elapsed);
  const stopped = command.type === "stop" || !command.visible || used >= festivalDailyLimit;
  return {
    status: used >= festivalDailyLimit ? "limit" : command.visible || command.type === "stop" ? "ok" : "hidden",
    clock: {
      ...current, used, paused: stopped,
      active: stopped ? null : { ...active, checkedAt: Math.max(active.checkedAt, now) },
    },
  };
}

function clockMessage(details, subject, mathLabel = "수학", koreanLabel = "국어") {
  if (details.persistenceFailed) return "학습 기록을 열 수 없어요. 다른 학습 탭을 닫고 새로고침해 주세요.";
  if (details.gate) return details.gate;
  if (details.wrongDate) return "기기의 날짜를 확인한 뒤 다시 열어 주세요.";
  if (details.dayEnded) return "날짜가 바뀌었어요. 동화책에서 오늘 할 활동을 골라 주세요.";
  if (details.wrongSubject) return `오늘은 ${subject === "math" ? koreanLabel : mathLabel} 공부를 시작했어요.`;
  if (details.remaining === 0) return "오늘 학습은 여기까지. 풀던 문제는 책갈피에 남아요.";
  if (details.blocked) return details.activityKind === "paper" ? "종이에 쓰는 중이에요. 쓰기를 마치고 돌아오세요."
    : "다른 탭에서 학습 중이에요. 그 탭을 닫고 돌아오세요.";
  return "";
}

function createFestivalClock(database, onChange, options = {}) {
  const { subject = "math", activity = null, review = false } = options;
  const tabId = crypto.randomUUID();
  let token = null;
  let requested = false;
  let failed = !database;
  let dayEnded = false;
  let leaving = false;
  let queue = Promise.resolve();

  const visible = () => !leaving && !document.hidden;
  const wantsTime = () => requested && !dayEnded && visible();

  function run(action, keys = [], update = null, metadata = {}) {
    const submissionToken = token;
    const execute = async () => {
      let result;
      let type = action;
      if (!failed) {
        try {
          result = await practiceTransaction(database, [studyClockKey, studyProgressKey, ...(activity ? [activity] : []), ...(review ? ["math-review"] : []), ...keys], (records, put) => {
            if (action === "checkpoint") {
              type = token ? (wantsTime() ? "pulse" : "stop") : (wantsTime() ? "start" : "read");
            }
            const now = Date.now();
            const previous = records.get(studyClockKey);
            const saved = previous && expireActivity(previous, now);
            let progress = records.get(studyProgressKey);
            if (previous?.active?.kind === "paper" && saved.active === null) {
              put(studyClockKey, saved);
              if (typeof recordStudyProgress === "function") {
                progress = recordStudyProgress(progress, "korean", "paper", saved, now, {}, { completed: true }, "stop");
                put(studyProgressKey, progress);
              }
            }
            const command = {
              type, subject, tabId, visible: visible(),
              ...(type === "start" ? { kind: "screen", id: crypto.randomUUID() }
                : type === "submit" ? submissionToken : token),
            };
            const repeated = metadata.submissionId && progress?.receipts?.[metadata.submissionId];
            if (repeated) return { clock: saved, now, status: "repeated", value: repeated };
            const gate = (type === "read" || type === "start" || type === "submit") && typeof studyGate === "function"
              ? studyGate(activity, progress, records.get(activity)) ||
                (review ? reviewGate(records, activity, studyDayState(saved, now), now) : "") : "";
            if (gate) return { clock: saved, now, status: "gate", gate };
            const transition = changeStudyClock(saved, command, now);
            if (transition.clock !== undefined && transition.clock !== previous) put(studyClockKey, transition.clock);
            if (transition.status === "limit" && transition.clock && typeof recordStudyProgress === "function") {
              put(studyProgressKey, recordStudyProgress(progress, subject, activity, transition.clock, now, {}, null, "pulse"));
            }
            if (transition.status === "ok") {
              const change = update?.(records, put, transition.clock, now);
              const next = typeof recordStudyProgress === "function"
                ? recordStudyProgress(progress, subject, activity, transition.clock, now, { origin: new URLSearchParams(location.search).get("from") === "festival" ? "festival" : null, ...metadata }, change, type)
                : progress;
              if (next !== undefined) put(studyProgressKey, next);
              const awardKey = change?.award && typeof canonicalAward === "function" ? canonicalAward(change.award) : null;
              const awarded = Boolean(awardKey && next?.awards?.[awardKey] && !progress?.awards?.[awardKey]);
              return { ...transition, now, value: change?.value, awarded };
            }
            return { ...transition, now };
          });
        } catch {
          failed = true;
        }
      }
      const now = result?.now ?? Date.now();
      const current = studyDayState(result?.clock, now);
      if (type === "start" && result?.status === "ok") {
        token = { id: current.active.id, day: current.day };
      }
      if (token && (current.active?.id !== token.id || current.day !== token.day)) {
        if (current.day !== token.day) dayEnded = true;
        token = null;
      }
      const wrongDate = current.day > studyDay(now);
      const remaining = studyRemaining(current, now);
      const wrongSubject = Boolean(current.subject && current.subject !== subject);
      const blocked = Boolean(current.active && current.active.id !== token?.id);
      const canStudy = !failed && wantsTime() && !wrongDate && remaining > 0 && Boolean(token) && !result?.gate;
      onChange({ remaining, wrongSubject, wrongDate, blocked, dayEnded,
        activityKind: current.active?.kind, canStudy, persistenceFailed: failed, gate: result?.gate });
      return { ok: ["ok", "repeated"].includes(result?.status), canStudy, value: result?.value,
        repeated: result?.status === "repeated", gate: result?.gate, awarded: result?.awarded };
    };
    const next = queue.then(execute);
    queue = next.catch(() => {});
    return next;
  }

  function checkpoint() {
    return run("checkpoint").then(result => result.canStudy);
  }

  function leave() {
    leaving = true;
    return checkpoint();
  }

  setInterval(() => void checkpoint(), 1000);
  document.addEventListener("visibilitychange", () => void checkpoint());
  window.addEventListener("pagehide", () => void leave());
  window.addEventListener("pageshow", () => {
    if (!leaving) return;
    leaving = false;
    void checkpoint();
  });
  return {
    setActive(value) {
      if (value === requested) return;
      requested = value;
      if (!value) void checkpoint();
    },
    checkpoint,
    leave,
    commit(keys, update, metadata) {
      return run("submit", keys, update, metadata);
    },
  };
}

function changePaperStudy(database, type, token) {
  return practiceTransaction(database, [studyClockKey, studyProgressKey], (records, put) => {
    const now = Date.now();
    const saved = records.get(studyClockKey);
    const projected = saved && expireActivity(saved, now);
    const ended = saved?.active?.kind === "paper" && projected.active === null;
    const result = changeStudyClock(projected, {
      type: type === "finish" ? "stop" : type, subject: "korean", kind: "paper", ...token,
      ...(type === "start" && { id: crypto.randomUUID() }),
    }, now);
    if (result.clock !== undefined && (type !== "read" || ended)) put(studyClockKey, result.clock);
    if (typeof recordStudyProgress === "function") {
      let progress = records.get(studyProgressKey);
      if (ended) progress = recordStudyProgress(progress, "korean", "paper", projected, now, {},
        { completed: true }, "stop");
      if (result.status === "ok") progress = recordStudyProgress(progress, "korean",
        "paper", result.clock, now, {}, type === "finish" ? { completed: true } : null,
        type === "finish" ? "stop" : type);
      if (progress !== undefined) put(studyProgressKey, progress);
    }
    return { ...result, now, day: studyDayState(result.clock, now) };
  });
}
