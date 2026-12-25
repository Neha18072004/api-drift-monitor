const KINDS = {
  field_removed: { symbol: '−', label: 'Field removed' },
  type_changed: { symbol: '~', label: 'Type changed' },
  type_added: { symbol: '~', label: 'New possible type' },
  became_optional: { symbol: '~', label: 'Became optional' },
  field_added: { symbol: '+', label: 'Field added' },
  became_required: { symbol: '~', label: 'Became required' },
  type_removed: { symbol: '~', label: 'Type no longer appears' },
};

// Same value as the limit in server/src/services/checkService.js.
const MAX_STORED_CHANGES = 1000;

export default function ChangeList({ changes }) {
  return (
    <>
      <ChangeGroup title="Breaking" changes={changes.filter((c) => c.severity === 'BREAKING')} />
      <ChangeGroup title="Safe" changes={changes.filter((c) => c.severity === 'SAFE')} />
      {changes.length >= MAX_STORED_CHANGES && (
        <p className="muted">Only the first {MAX_STORED_CHANGES} changes are kept.</p>
      )}
    </>
  );
}

function ChangeGroup({ title, changes }) {
  if (changes.length === 0) return null;

  return (
    <div className={`change-group change-group-${title.toLowerCase()}`}>
      <h3>{title} ({changes.length})</h3>
      <ul>
        {changes.map((change) => (
          <ChangeRow key={`${change.path} ${change.kind}`} change={change} />
        ))}
      </ul>
    </div>
  );
}

function ChangeRow({ change }) {
  const { symbol, label } = KINDS[change.kind];
  return (
    <li className="change-row">
      <span className="change-symbol" aria-hidden="true">{symbol}</span>
      <code className="change-path">{change.path}</code>
      <span className="change-kind">{label}</span>
      <span className="change-types">
        <code>{change.before ?? 'not present'}</code>
        <span aria-hidden="true"> → </span>
        <span className="visually-hidden"> changed to </span>
        <code>{change.after ?? 'not present'}</code>
      </span>
    </li>
  );
}
