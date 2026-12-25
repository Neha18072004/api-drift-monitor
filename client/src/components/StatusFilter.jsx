import { STATUSES } from './StatusBadge.jsx';

// Shows the count for each status. Each count is also the button that filters by it.
export default function StatusFilter({ stats, selected, onSelect }) {
  const options = [
    { value: '', label: 'All', count: stats?.total },
    ...Object.entries(STATUSES).map(([value, { label, symbol }]) => ({
      value,
      label,
      symbol,
      count: stats?.[value],
    })),
  ];

  return (
    <div className="status-filter" role="group" aria-label="Filter by status">
      {options.map(({ value, label, symbol, count }) => (
        <button
          key={value}
          type="button"
          aria-pressed={selected === value}
          onClick={() => onSelect(value)}
        >
          <span className="count">{count ?? '–'}</span>
          <span className={`status status-${value || 'all'}`}>
            {symbol && <span className="status-symbol" aria-hidden="true">{symbol}</span>}
            {label}
          </span>
        </button>
      ))}
    </div>
  );
}
