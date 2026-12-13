import type { WeeklyReport } from "@/lib/stats";

function trend(now: number, prev: number): string {
  const diff = now - prev;
  if (diff === 0) return "지난주와 같아요";
  return `지난주보다 ${Math.abs(diff)}개 ${diff > 0 ? "많아요" : "적어요"}`;
}

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];
const short = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;

/** 주간 회고 카드. 본문 없이 날짜·기분·태그 개수만 써요. */
export default function WeeklyCard({ report, sample }: { report: WeeklyReport; sample: boolean }) {
  const top = report.moods[0];
  return (
    <section className="card weekly" id="weekly">
      <h2>
        이번 주 <span className="weekly-range">{short(report.from)}~{short(report.to)}</span>
        {sample && <span className="badge">가짜 데이터의 한 주</span>}
      </h2>
      <p className="takeaway">
        노트 <strong>{report.notes}개</strong>, {report.daysWritten}일 기록했어요. {trend(report.notes, report.prevNotes)}.
        {top && (
          <>
            {" "}가장 많이 적은 기분은 <strong>{top.mood}</strong>({top.count}번)이에요.
          </>
        )}
      </p>
      <div className="weekly-grid">
        <div>
          <span className="mini-label">기록한 날</span>
          <div className="week-dots" aria-label={`7일 중 ${report.daysWritten}일`}>
            {WEEKDAYS.map((d, i) => (
              <span key={d} className={report.dayFlags[i] ? "on" : ""} title={`${d}요일${report.dayFlags[i] ? " 기록함" : ""}`}>
                {d}
              </span>
            ))}
          </div>
        </div>
        <div>
          <span className="mini-label">기분 (지난주)</span>
          <p className="weekly-list">
            {report.moods.length
              ? report.moods.map((m) => `${m.mood} ${m.count} (${m.prev})`).join(" · ")
              : "기분 기록이 없어요"}
          </p>
        </div>
        <div>
          <span className="mini-label">새로 나온 주제</span>
          <p className="weekly-list">
            {report.newTags.length ? report.newTags.map((t) => `#${t}`).join(" ") : "지난 4주와 같은 주제예요"}
          </p>
        </div>
      </div>
    </section>
  );
}
