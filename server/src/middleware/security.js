/**
 * Sanitize request objects against NoSQL operator and prototype injection.
 */
const sanitizeNoSql = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeNoSql);

  return Object.fromEntries(Object.entries(obj)
    .filter(([key]) => !key.startsWith('$') && !key.includes('.') &&
      !['__proto__', 'constructor', 'prototype'].includes(key))
    .map(([key, value]) => [key, sanitizeNoSql(value)]));
};

const sanitizeInput = (req, res, next) => {
  if (req.body) req.body = sanitizeNoSql(req.body);
  // Express 5 exposes query through a getter.
  if (req.query) Object.defineProperty(req, 'query', {
    value: sanitizeNoSql(req.query), writable: true, configurable: true,
  });
  if (req.params) req.params = sanitizeNoSql(req.params);
  next();
};

module.exports = { sanitizeInput, sanitizeNoSql };
