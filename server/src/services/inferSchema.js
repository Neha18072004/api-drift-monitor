// A schema node looks like this:
//   {
//     types: ['object', 'null'],                       every type seen here
//     properties: [{ name, optional, schema }],        only when types has 'object'
//     items: node, or null when unknown,               only when types has 'array'
//   }
// Properties are a list, not an object, because API field names may contain "."
// or start with "$", which are awkward as MongoDB keys.

const TYPE_ORDER = ['object', 'array', 'string', 'number', 'boolean', 'null'];

// MongoDB rejects documents nested over 100 levels, and each JSON object
// level uses three of them (properties, entry, schema).
export const MAX_DEPTH = 30;

export function inferSchema(json) {
  return inferNode(json, 1);
}

function inferNode(value, depth) {
  if (depth > MAX_DEPTH) {
    throw new Error(`JSON is nested more than ${MAX_DEPTH} levels deep`);
  }

  const type = getType(value);
  if (type === 'object') return inferObject(value, depth);
  if (type === 'array') return inferArray(value, depth);
  return { types: [type] };
}

function getType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function inferObject(object, depth) {
  const properties = Object.entries(object).map(([name, value]) => ({
    name,
    optional: false,
    schema: inferNode(value, depth + 1),
  }));
  return { types: ['object'], properties };
}

function inferArray(array, depth) {
  const itemSchemas = array.map((item) => inferNode(item, depth + 1));
  return { types: ['array'], items: mergeSchemas(itemSchemas) };
}

// Combines the schemas of all items in an array into one. Returns null for no items.
function mergeSchemas(schemas) {
  if (schemas.length === 0) return null;

  const seenTypes = new Set(schemas.flatMap((schema) => schema.types));
  const merged = { types: TYPE_ORDER.filter((type) => seenTypes.has(type)) };

  if (seenTypes.has('object')) {
    merged.properties = mergeProperties(schemas.filter((schema) => schema.properties));
  }
  if (seenTypes.has('array')) {
    merged.items = mergeSchemas(schemas.map((schema) => schema.items).filter(Boolean));
  }
  return merged;
}

function mergeProperties(objectSchemas) {
  const propertiesByName = new Map();
  for (const property of objectSchemas.flatMap((schema) => schema.properties)) {
    const sameName = propertiesByName.get(property.name) ?? [];
    sameName.push(property);
    propertiesByName.set(property.name, sameName);
  }

  return [...propertiesByName].map(([name, found]) => ({
    name,
    optional: found.length < objectSchemas.length || found.some((property) => property.optional),
    schema: mergeSchemas(found.map((property) => property.schema)),
  }));
}
