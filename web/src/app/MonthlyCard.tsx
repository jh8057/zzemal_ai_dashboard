import type { MonthlyReport } from "@/lib/stats";

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

function trend(now: number, prev: number, unit: string): string {
  const diff = now - prev;
  if (diff === 0) return `지난달과 같아요`;
  return `지난달보다 ${Math.abs(diff)}${unit} ${diff > 0 ? "많아요" : "적어요"}`;
}

function moodChange(count: number, prev: number): string {
  if (prev === 0) return "새로";
  const diff = count - prev;
  return diff === 0 ? "같음" : diff > 0 ? `▲${diff}` : `▼${-diff}`;
}

/** 월간 회고 카드. 이번 달과 지난달을 개수로만 비교해요(날짜 목록, 본문 없음). */
export default function MonthlyCard({ report, sample }: { report: MonthlyReport; sample: boolean }) {
  const [, m] = report.month.split("-");
  const ratio = report.daysInMonth ? report.daysWritten / report.daysInMonth : 0;
  const maxDay = Math.max(1, ...report.byWeekday);
  const busiest = report.byWeekday.some((n) => n > 0) ? report.byWeekday.indexOf(Math.max(...report.byWeekday)) : null;

  return (
    <section className="card weekly monthly" id="monthly">
      <h2>
        이번 달 <span className="weekly-range">{Number(m)}월</span>
        {sample && <span className="badge">가짜 데이터의 한 달</span>}
      </h2>
      <p className="takeaway">
        노트 <strong>{report.notes}개</strong>로 {trend(report.notes, report.prevNotes, "개")}.{" "}
        {report.daysInMonth}일 중 <strong>{report.daysWritten}일</strong> 기록했고, 가장 길게 이어 쓴 건{" "}
        <strong>{report.longestStreak}일</strong>이에요.
      </p>
      <div className="weekly-grid">
        <div>
          <span className="mini-label">기록한 날 (지난달 {report.prevDaysWritten}일)</span>
          <div
            className="monthly-meter"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={report.daysInMonth}
            aria-valuenow={report.daysWritten}
            aria-label={`${report.daysInMonth}일 중 ${report.daysWritten}일 기록`}
          >
            <div style={{ width: `${ratio * 100}%` }} />
          </div>
          <span className="monthly-meter-label">
            {report.daysWritten}/{report.daysInMonth}일 · {Math.round(ratio * 100)}%
          </span>
        </div>
        <div>
          <span className="mini-label">요일별 노트{busiest !== null && ` (${WEEKDAYS[busiest]}요일이 가장 많아요)`}</span>
          <div className="monthly-days" role="img" aria-label={WEEKDAYS.map((d, i) => `${d} ${report.byWeekday[i]}개`).join(", ")}>
            {WEEKDAYS.map((d, i) => (
              <span key={d} title={`${d}요일 ${report.byWeekday[i]}개`}>
                <span className="monthly-day-bar" style={{ height: `${(report.byWeekday[i] / maxDay) * 100}%` }} />
                <span className="monthly-day-label">{d}</span>
              </span>
            ))}
          </div>
        </div>
        <div>
          <span className="mini-label">기분 (지난달보다)</span>
          <p className="weekly-list">
            {report.moods.length
              ? report.moods.map((x) => `${x.mood} ${x.count} (${moodChange(x.count, x.prev)})`).join(" · ")
              : "기분 기록이 없어요"}
          </p>
          <span className="mini-label">새로 나온 주제</span>
          <p className="weekly-list">
            {report.newTags.length ? report.newTags.map((t) => `#${t}`).join(" ") : "지난 3달과 같은 주제예요"}
          </p>
        </div>
      </div>
    </section>
  );
}
