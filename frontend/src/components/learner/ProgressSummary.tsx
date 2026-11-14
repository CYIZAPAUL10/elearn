export default function ProgressSummary({
  title,
  completed,
  required,
  percent,
}: {
  title: string;
  completed: number;
  required: number;
  percent: number;
}) {
  if (required === 0) return <p>This course has no required lessons yet.</p>;
  return (
    <>
      <p>
        {completed} of {required} required lessons completed ({percent}%)
      </p>
      <progress
        className="course-progress"
        max={required}
        value={completed}
        aria-label={`Progress in ${title}`}
      >
        {percent}%
      </progress>
    </>
  );
}