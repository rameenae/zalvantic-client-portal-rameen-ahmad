import { STATUS_LABELS, type ProjectStatus } from '../api/projects';

export default function StatusBadge({ status }: { status: ProjectStatus }) {
  return <span className={`status status-${status}`}>{STATUS_LABELS[status]}</span>;
}