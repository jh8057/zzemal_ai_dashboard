"use client";

import { useEffect, useState } from "react";

type Trace = { name: string; input: unknown; output: unknown };
type Answer = { answer: string; trace: Trace[]; stopReason: string; model: string; data: string };

const EXAMPLES = [
  "전체 노트 중 공개할 수 있는 비율은 얼마나 돼?",
  "가장 노트가 많은 폴더 세 개를 알려줘",
  "최근 석 달 동안 기록이 늘었어 줄었어?",
  "자주 함께 나오는 주제는 뭐야?",
];

// GitHub Pages 같은 정적 배포에는 서버가 없어서 질문 창을 쓸 수 없어요.
const STATIC_BUILD = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

export default function AskBox() {
  if (STATIC_BUILD) {
    return (
      <section className="card">
        <h2>이 배포판에서는 질문 창을 쓸 수 없어요</h2>
        <p className="lead small">
          이 사이트는 GitHub Pages에 정적 파일로만 올라가 있어서 Claude API를 부를 서버가 없어요. 저장소를 받아
          로컬에서 <code>ASK_ENABLED=1</code>과 API 키를 넣고 실행하면 질문할 수 있어요.
        </p>
      </section>
    );
  }
  return <LiveAskBox />;
}

function LiveAskBox() {
  const [status, setStatus] = useState<{ enabled: boolean; reason?: string } | null>(null);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ask")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ enabled: false, reason: "질문 창 상태를 확인하지 못했어요." }));
  }, []);

  async function ask(q: string) {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error ?? `오류 ${res.status}`);
      else setResult(json);
    } catch {
      setError("서버에 연결하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  if (status && !status.enabled) {
    return (
      <section className="card">
        <h2>지금은 질문 창이 꺼져 있어요</h2>
        <p className="lead small">{status.reason}</p>
      </section>
    );
  }

  return (
    <>
      <section className="card">
        <form
          className="ask-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) ask(question.trim());
          }}
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder="통계에 대해 물어보세요"
            aria-label="질문"
            disabled={busy || !status}
          />
          <button type="submit" disabled={busy || !status || !question.trim()}>
            {busy ? "생각 중…" : "묻기"}
          </button>
        </form>
        <div className="ask-examples">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={busy || !status}
              onClick={() => {
                setQuestion(ex);
                ask(ex);
              }}
            >
              {ex}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <section className="card">
          <p className="ask-error">{error}</p>
        </section>
      )}

      {result && (
        <section className="card">
          <h2>답</h2>
          <p className="ask-answer">{result.answer}</p>
          <details className="ask-trace">
            <summary>
              에이전트가 부른 도구 {result.trace.length}번 · {result.model} ·{" "}
              {result.data === "local" ? "내 통계" : "가짜 데이터"}
            </summary>
            {result.trace.map((t, i) => (
              <div key={i} className="ask-step">
                <code>
                  {t.name}({JSON.stringify(t.input)})
                </code>
                <pre>{JSON.stringify(t.output, null, 2)}</pre>
              </div>
            ))}
          </details>
        </section>
      )}
    </>
  );
}
