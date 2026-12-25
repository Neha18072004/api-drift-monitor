const SEVERITY_BY_KIND = {
  field_removed: 'BREAKING',
  type_changed: 'BREAKING',
  type_added: 'BREAKING',
  became_optional: 'BREAKING',
  field_added: 'SAFE',
  became_required: 'SAFE',
  type_removed: 'SAFE',
};

export function compareSchemas(baseline, current) {
  return compareNodes(baseline, current, '');
}

function compareNodes(before, after, path) {
  return [
    ...compareTypes(before, after, path),
    ...compareProperties(before.properties, after.properties, path),
    ...compareItems(before.items, after.items, path),
  ];
}

function compareTypes(before, after, path) {
  const added = after.types.filter((type) => !before.types.includes(type));
  const removed = before.types.filter((type) => !after.types.includes(type));
  const change = (kind) =>
    createChange(path || '(root)', kind, formatTypes(before), formatTypes(after));

  // No type in common: a replacement, reported once instead of as added plus removed.
  if (removed.length === before.types.length) return [change('type_changed')];

  const changes = [];
  if (added.length > 0) changes.push(change('type_added'));
  if (removed.length > 0) changes.push(change('type_removed'));
  return changes;
}

function compareProperties(before, after, parentPath) {
  // A side has no properties when it was never an object.
  if (!before || !after) return [];

  const beforeByName = new Map(before.map((property) => [property.name, property]));
  const afterByName = new Map(after.map((property) => [property.name, property]));

  const removedOrChanged = before.flatMap((property) =>
    compareProperty(property, afterByName.get(property.name), joinPath(parentPath, property.name)),
  );
  const added = after
    .filter((property) => !beforeByName.has(property.name))
    .map(({ name, schema }) =>
      createChange(joinPath(parentPath, name), 'field_added', null, formatTypes(schema)),
    );

  return [...removedOrChanged, ...added];
}

function compareProperty(before, after, path) {
  if (!after) return [createChange(path, 'field_removed', formatTypes(before.schema), null)];

  return [
    ...compareOptional(before, after, path),
    ...compareNodes(before.schema, after.schema, path),
  ];
}

function compareItems(before, after, path) {
  // Items are null when the array was empty, so there is nothing to compare.
  if (!before || !after) return [];
  return compareNodes(before, after, `${path}[]`);
}

function compareOptional(before, after, path) {
  if (before.optional === after.optional) return [];
  return after.optional
    ? [createChange(path, 'became_optional', 'required', 'optional')]
    : [createChange(path, 'became_required', 'optional', 'required')];
}

function createChange(path, kind, before, after) {
  return { path, kind, severity: SEVERITY_BY_KIND[kind], before, after };
}

function joinPath(parentPath, name) {
  return parentPath ? `${parentPath}.${name}` : name;
}

function formatTypes(schema) {
  return schema.types.join(' | ');
}
