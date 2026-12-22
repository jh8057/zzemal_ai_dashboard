"use client";

import { useEffect, useState } from "react";

import { MAX_HISTORY_TURNS, suggestFollowUps } from "@/lib/ask-followups";

import AgentDemo from "./AgentDemo";

type Trace = { name: string; input: unknown; output: unknown };
type Answer = { answer: string; trace: Trace[]; stopReason: string; model: string; data: string };

const EXAMPLES = [
  "전체 노트 중 공개할 수 있는 비율은 얼마나 돼?",
  "가장 노트가 많은 폴더 세 개를 알려줘",
  "최근 석 달 동안 기록이 늘었어 줄었어?",
  "자주 함께 나오는 주제는 뭐야?",
];

// GitHub Pages 같은 정적 배포에는 서버가 없어서, 질문 창 대신 에이전트가 답하는 과정을 보여줘요.
const STATIC_BUILD = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

export default function AskBox() {
  if (STATIC_BUILD) {
    return (
      <>
        <AgentDemo />
        <section className="card">
          <h2>직접 질문하려면</h2>
          <p className="lead small">
            이 사이트에는 Gemini API를 부를 서버가 없어서 정해진 질문만 볼 수 있어요. 저장소를 받아 로컬에서{" "}
            <code>ASK_ENABLED=1</code>과 API 키를 넣고 실행하면 자유롭게 질문할 수 있어요.
          </p>
        </section>
      </>
    );
  }
  return <LiveAskBox />;
}

// 화면에 남겨 두는 질문 수. 서버에는 이 중 최근 MAX_HISTORY_TURNS 개만 보내요.
const KEEP_TURNS = 6;

type Turn = { question: string; result: Answer };

function LiveAskBox() {
  const [status, setStatus] = useState<{ enabled: boolean; reason?: string } | null>(null);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  // 답을 기다리는 동안 보여 줄 질문
  const [pending, setPending] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [followUp, setFollowUp] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ask")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ enabled: false, reason: "질문 창 상태를 확인하지 못했어요." }));
  }, []);

  const continuing = followUp && turns.length > 0;
  const last = turns.at(-1);
  // 추천 질문은 "방금 폴더들"처럼 앞 답을 가리키니, 이어서 묻기를 끄면 예시 질문으로 돌아가요.
  const suggestions = last && followUp
    ? suggestFollowUps(
        last.result.trace.map((t) => t.name),
        turns.map((t) => t.question),
      )
    : [];

  async function ask(q: string, keep: boolean) {
    setBusy(true);
    setPending(q);
    setError(null);
    const previous = keep ? turns : [];
    const history = previous.slice(-MAX_HISTORY_TURNS).map((t) => ({
      question: t.question,
      answer: t.result.answer,
      calls: t.result.trace.map(({ name, input }) => ({ name, input })),
    }));
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(history.length ? { question: q, history } : { question: q }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error ?? `오류 ${res.status}`);
      else {
        setTurns([...previous, { question: q, result: json }].slice(-KEEP_TURNS));
        setQuestion("");
      }
    } catch {
      setError("서버에 연결하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  if (status && !status.enabled) {
    return (
      <>
        <section className="card">
          <h2>지금은 질문 창이 꺼져 있어요</h2>
          <p className="lead small">{status.reason}</p>
        </section>
        <AgentDemo />
      </>
    );
  }

  return (
    <>
      {turns.map((t, i) => (
        <section key={i} className="card ask-turn">
          <p className="ask-question">
            <span className="ask-who">질문</span>
            {t.question}
          </p>
          <p className="ask-answer">{t.result.answer}</p>
          <details className="ask-trace">
            <summary>
              에이전트가 부른 도구 {t.result.trace.length}번 · {t.result.model} ·{" "}
              {t.result.data === "local" ? "내 통계" : "가짜 데이터"}
            </summary>
            {t.result.trace.map((step, j) => (
              <div key={j} className="ask-step">
                <code>
                  {step.name}({JSON.stringify(step.input)})
                </code>
                <pre>{JSON.stringify(step.output, null, 2)}</pre>
              </div>
            ))}
          </details>
        </section>
      ))}

      {busy && (
        <section className="card ask-turn" aria-busy="true">
          <p className="ask-question">
            <span className="ask-who">질문</span>
            {pending}
          </p>
          <p className="loading-text" role="status">
            도구로 통계를 확인하며 답을 만드는 중이에요. 보통 몇 초 걸려요.
          </p>
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </section>
      )}

      {error && (
        <section className="card">
          <p className="ask-error">{error}</p>
        </section>
      )}

      <section className="card">
        {turns.length > 0 && (
          <div className="ask-continue">
            <label>
              <input type="checkbox" checked={followUp} onChange={(e) => setFollowUp(e.target.checked)} disabled={busy} />
              앞 답 이어서 묻기
            </label>
            <span className="ask-hint">
              {continuing
                ? `최근 질문 ${Math.min(turns.length, MAX_HISTORY_TURNS)}개와 그때 본 통계를 함께 보내요.`
                : "새 질문으로 처음부터 물어요."}
            </span>
            <button type="button" className="ask-reset" disabled={busy} onClick={() => setTurns([])}>
              대화 지우기
            </button>
          </div>
        )}
        {!status && (
          <p className="loading-text" role="status">
            질문 창을 준비하는 중이에요…
          </p>
        )}
        <form
          className="ask-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) ask(question.trim(), continuing);
          }}
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder={continuing ? "앞 답에 이어서 물어보세요" : "통계에 대해 물어보세요"}
            aria-label="질문"
            disabled={busy || !status}
          />
          <button type="submit" disabled={busy || !status || !question.trim()}>
            {busy ? "생각 중…" : "묻기"}
          </button>
        </form>
        <div className="ask-examples" aria-label={suggestions.length ? "이어서 물을 질문" : "예시 질문"}>
          {(suggestions.length ? suggestions : EXAMPLES).map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={busy || !status}
              onClick={() => {
                setQuestion(ex);
                ask(ex, suggestions.length > 0);
              }}
            >
              {ex}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
