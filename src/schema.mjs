// The small part of JSON Schema that the tools need: helpers to write a schema, and a check of the arguments received.

export const text = (description) => ({ type: 'string', minLength: 1, maxLength: 100, description });
export const choice = (description, values) => ({ type: 'string', enum: values, description });
export const flag = (description) => ({ type: 'boolean', description });

export const string = { type: 'string' };
export const integer = { type: 'integer' };
export const number = { type: 'number' };
export const boolean = { type: 'boolean' };
export const list = (items) => ({ type: 'array', items });
export const object = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
export const range = list(integer);

export const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Checks the arguments of a tool. Returns a sentence about the first problem, or nothing. */
export function problem(schema, given) {
  const { properties = {}, required = [] } = schema;
  const known = Object.keys(properties);
  for (const name of required) {
    if (!Object.hasOwn(given, name)) return `Missing argument "${name}": ${properties[name].description}`;
  }
  for (const [name, value] of Object.entries(given)) {
    if (!known.includes(name)) {
      return `Unknown argument "${name.slice(0, 40)}". ${known.length ? `This tool takes: ${known.join(', ')}.` : 'This tool takes no argument.'}`;
    }
    const rule = properties[name];
    const fits = rule.type === 'integer' ? Number.isInteger(value) : typeof value === rule.type;
    if (!fits) return `"${name}" must be ${rule.type === 'integer' ? 'an' : 'a'} ${rule.type}.`;
    if (rule.enum && !rule.enum.includes(value)) return `"${name}" must be one of: ${rule.enum.join(', ')}.`;
    if (rule.maxLength && (!value.trim() || value.length > rule.maxLength)) return `"${name}" must have 1 to ${rule.maxLength} characters.`;
    if (rule.maximum && (value < rule.minimum || value > rule.maximum)) return `"${name}" must be from ${rule.minimum} to ${rule.maximum}.`;
  }
  return undefined;
}
