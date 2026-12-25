import { useState } from 'react';

const OPEN_LEVELS = 3;

// Draws the structure produced by server/src/services/inferSchema.js.
export default function SchemaTree({ schema }) {
  return (
    <ul className="schema-tree">
      <SchemaNode name="response" schema={schema} level={1} />
    </ul>
  );
}

function SchemaNode({ name, optional = false, schema, level }) {
  const [isOpen, setIsOpen] = useState(level <= OPEN_LEVELS);
  const children = getChildren(schema);

  const label = (
    <>
      <span className="schema-name">{name}</span>
      <span className="schema-type">{describeTypes(schema)}</span>
      {optional && <span className="tag">optional</span>}
    </>
  );

  if (children.length === 0) return <li className="schema-leaf">{label}</li>;

  return (
    <li>
      <button
        type="button"
        className="schema-toggle"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="schema-arrow" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
        {label}
      </button>
      {isOpen && (
        <ul>
          {children.map((child) => (
            <SchemaNode key={child.key} {...child.props} level={level + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

function getChildren({ properties = [], items }) {
  const children = properties.map((property) => ({
    key: `property ${property.name}`,
    props: property,
  }));
  if (items) children.push({ key: 'items', props: { name: '[each item]', schema: items } });
  return children;
}

function describeTypes({ types, items }) {
  const text = types.join(' | ');
  return types.includes('array') && !items ? `${text} (items unknown)` : text;
}
