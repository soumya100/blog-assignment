/**
 * Sanitize request objects against NoSQL Operator Injection
 * Recursively strips any keys starting with '$' or containing '.'
 */
const sanitizeNoSql = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map(sanitizeNoSql);
  }

  // Avoid prototype setters and reject prototype-manipulation keys at every depth.
  return Object.fromEntries(Object.entries(obj)
    .filter(([key]) => !key.startsWith('
};

const sanitizeInput = (req, res, next) => {
  if (req.body) req.body = sanitizeNoSql(req.body);
  // Express 5 exposes query as a getter; shadow it with the sanitized snapshot.
  if (req.query) Object.defineProperty(req, 'query', { value: sanitizeNoSql(req.query), writable: true, configurable: true });
  if (req.params) req.params = sanitizeNoSql(req.params);
  next();
};

module.exports = {
  sanitizeInput,
  sanitizeNoSql,
};
) && !key.includes('.') &&
      !['__proto__', 'constructor', 'prototype'].includes(key))
    .map(([key, value]) => [key, sanitizeNoSql(value)]));
};

const sanitizeInput = (req, res, next) => {
  if (req.body) req.body = sanitizeNoSql(req.body);
  if (req.query) req.query = sanitizeNoSql(req.query);
  if (req.params) req.params = sanitizeNoSql(req.params);
  next();
};

module.exports = {
  sanitizeInput,
  sanitizeNoSql,
};
