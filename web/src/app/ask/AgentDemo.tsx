"use client";

import { useEffect, useState } from "react";

import runsJson from "@/data/ask-runs.sample.json";
import type { ToolTrace } from "@/lib/ask-agent";
import { checkNumbers, groupRounds, summarizeOutput, type DemoRun, type DemoRuns } from "@/lib/ask-demo";
import { ASK_TOOLS } from "@/lib/ask-tools";

const DEMO = runsJson as DemoRuns;

// 화면에서 한 단계씩 여는 간격. 실제 응답 시간과는 상관없어요.
const STEP_MS = 1100;

type Step = { kind: "pick"; tools: ToolTrace[]; again: boolean } | { kind: "result"; tools: ToolTrace[] } | { kind: "answer" };

function stepsOf(run: DemoRun): Step[] {
  const rounds = groupRounds(run.trace);
  if (!rounds.length) return [{ kind: "pick", tools: [], again: false }, { kind: "answer" }];
  return [
    ...rounds.flatMap((tools, i): Step[] => [{ kind: "pick", tools, again: i > 0 }, { kind: "result", tools }]),
    { kind: "answer" },
  ];
}

const callText = (t: ToolTrace) => {
  const input = JSON.stringify(t.input);
  return `${t.name}(${input === "{}" ? "" : input})`;
};

function pickTitle(step: { tools: ToolTrace[]; again: boolean }): string {
  if (!step.tools.length) return "도구를 부르지 않기로 해요";
  if (step.again) return "결과를 받은 뒤 도구를 더 골라요";
  return step.tools.length > 1 ? `도구 ${step.tools.length}개를 한꺼번에 골라요` : "도구를 골라요";
}

function PickStep({ step }: { step: Step & { kind: "pick" } }) {
  const chosen = new Set(step.tools.map((t) => t.name));
  return (
    <>
      <h3>{pickTitle(step)}</h3>
      <ul className="demo-tools" aria-label="쓸 수 있는 도구 5개">
        {ASK_TOOLS.map((t) => (
          <li key={t.name} className={chosen.has(t.name) ? "chosen" : undefined}>
            {chosen.has(t.name) && <span aria-hidden>✓ </span>}
            {t.name}
            {chosen.has(t.name) && <span className="sr-only"> (고름)</span>}
          </li>
        ))}
      </ul>
      {!step.tools.length && <p className="demo-text">다섯 도구 모두 통계만 돌려줘서, 이 질문에 쓸 수 있는 도구가 없어요.</p>}
    </>
  );
}

function ResultStep({ tools }: { tools: ToolTrace[] }) {
  return (
    <>
      <h3>통계를 받아요</h3>
      {tools.map((t, i) => (
        <div key={i} className="demo-result">
          <code>{callText(t)}</code>
          <p className="demo-text">{summarizeOutput(t)}</p>
          <details className="ask-trace">
            <summary>받은 데이터 그대로 보기</summary>
            <div className="ask-step">
              <pre tabIndex={0} aria-label={`${t.name} 결과`}>
                {JSON.stringify(t.output, null, 2)}
              </pre>
            </div>
          </details>
        </div>
      ))}
    </>
  );
}

function AnswerStep({ run }: { run: DemoRun }) {
  const numbers = checkNumbers(run.answer, run.trace);
  return (
    <>
      <h3>답해요</h3>
      <p className="ask-answer">{run.answer}</p>
      {numbers.length > 0 && (
        <div className="demo-check">
          <p>답에 나온 숫자(날짜 제외)가 받은 데이터에도 있는지 화면에서 바로 대조했어요.</p>
          <ul>
            {numbers.map((n) => (
              <li key={n.text} className={n.found ? "found" : undefined}>
                <strong>{n.text}</strong> {n.found ? "있음" : "데이터에 그대로는 없음, 따로 계산한 값인지 확인 필요"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Origin() {
  if (DEMO.kind === "recorded") {
    const day = new Date(DEMO.recordedAt).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
    return (
      <p className="demo-origin">
        <span className="badge">미리 기록한 실행</span>
        {day}에 {DEMO.model} 모델이 가짜 일기 통계로 답한 기록이에요. 지금 AI를 부르지는 않아요. 단계가 열리는 속도는 실제 응답
        시간과 달라요.
      </p>
    );
  }
  return (
    <p className="demo-origin">
      <span className="badge warn">예시 대본</span>
      실제 AI 실행 기록이 아니에요. 어떤 도구를 고르고 어떻게 답하는지는 미리 써 둔 예시이고, 도구가 돌려준 데이터는 실제 코드가
      가짜 일기로 계산한 값이에요.
    </p>
  );
}

/** 질문을 고르면 에이전트가 도구를 고르고, 통계를 받고, 답하는 과정을 한 단계씩 보여줘요. API는 부르지 않아요. */
export default function AgentDemo() {
  const [index, setIndex] = useState(0);
  const run = DEMO.runs[index];
  const steps = stepsOf(run);
  // 처음에는 첫 질문의 전체 과정을 펼쳐 두고, 질문을 누르면 처음부터 재생해요.
  const [shown, setShown] = useState(Infinity);
  const playing = shown < steps.length;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, shown]);

  function play(i: number) {
    setIndex(i);
    setShown(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? Infinity : 1);
  }

  return (
    <section className="card demo" aria-labelledby="demo-title">
      <h2 id="demo-title">에이전트가 답하는 과정</h2>
      <Origin />

      <div className="ask-examples demo-questions" role="group" aria-label="질문 고르기">
        {DEMO.runs.map((r, i) => (
          <button key={r.id} type="button" aria-pressed={i === index} onClick={() => play(i)}>
            {r.question}
          </button>
        ))}
      </div>

      <div className="demo-head">
        <p className="ask-question">
          <span className="ask-who">질문</span>
          {run.question}
        </p>
        <button type="button" className="ask-reset" onClick={() => (playing ? setShown(Infinity) : play(index))}>
          {playing ? "한 번에 보기" : "처음부터 다시 보기"}
        </button>
      </div>

      <ol className={shown === Infinity ? "demo-steps" : "demo-steps playing"} aria-live="polite">
        {steps.slice(0, shown).map((step, i) => (
          <li key={`${run.id}-${i}`} className={`demo-step ${step.kind}`}>
            <span className="demo-num" aria-hidden>
              {i + 1}
            </span>
            <div className="demo-body">
              {step.kind === "pick" && <PickStep step={step} />}
              {step.kind === "result" && <ResultStep tools={step.tools} />}
              {step.kind === "answer" && <AnswerStep run={run} />}
            </div>
          </li>
        ))}
      </ol>
      {playing && (
        <p className="demo-wait" aria-hidden>
          다음 단계로 가는 중…
        </p>
      )}
    </section>
  );
}
