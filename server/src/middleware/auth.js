/**
 * Shared Auth Middleware
 * JWT verification — used by all protected routes.
 * Replaces 29 copy-pasted authCheck functions.
 */
const jwt = require('jsonwebtoken');

const authCheck = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }
    req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

module.exports = { authCheck };
