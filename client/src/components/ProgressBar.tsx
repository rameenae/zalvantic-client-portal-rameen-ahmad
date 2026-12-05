export default function ProgressBar({
  percent,
  approved,
  total,
}: {
  percent: number;
  approved: number;
  total: number;
}) {
  return (
    <div className="progress-wrap">
      <div
        className="progress-bar"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="progress-fill" style={{ width: `${percent}%` }} />
      </div>
      <span className="muted">
        {total === 0 ? 'No milestones yet' : `${percent}% (${approved} of ${total} milestones approved)`}
      </span>
    </div>
  );
}