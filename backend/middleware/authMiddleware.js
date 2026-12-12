const { verifyToken } = require('../utils/auth');
const User = require('../models/User');
const localStore = require('../utils/localStore');

const resolveUserFromToken = async (decoded) => {
  if (!decoded || !decoded.id) return null;

  if (User.db && User.db.readyState === 1) {
    try {
      const user = await User.findById(decoded.id).select('-password');
      return user || null;
    } catch (dbErr) {
      return null;
    }
  }

  // Local fallback is only reachable in non-production environments (or ALLOW_LOCAL_FALLBACK=true)
  const localUser =
    localStore.findOne('users', (u) => localStore.getId(u) === String(decoded.id)) ||
    (decoded.email
      ? localStore.findOne('users', (u) => u.email === String(decoded.email).toLowerCase())
      : null);

  if (localUser) {
    const { password, ...safeUser } = localUser;
    return safeUser;
  }

  return null;
};

/**
 * Middleware to protect routes and verify JWT token
 */
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];

      if (!token) {
        return res.status(401).json({
          status: 'fail',
          message: 'Not authorized: Bearer token is missing'
        });
      }

      // Verify token
      const decoded = verifyToken(token);
      const resolvedUser = await resolveUserFromToken(decoded);
      if (!resolvedUser) {
        return res.status(401).json({
          status: 'fail',
          message: 'Not authorized: Account not found or session expired. Please sign in again.'
        });
      }
      req.user = resolvedUser;

      return next();
    } catch (error) {
      return res.status(401).json({
        status: 'fail',
        message: 'Not authorized: Invalid or expired token',
        error: error.message
      });
    }
  }

  return res.status(401).json({
    status: 'fail',
    message: 'Not authorized: Authorization header with Bearer token is required'
  });
};

/**
 * Middleware to authorize specific roles
 * @param  {...string} roles - e.g. 'candidate', 'recruiter', 'admin'
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        status: 'fail',
        message: 'Not authorized: User identity not found'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'fail',
        message: `Forbidden: Access denied. Required role(s): [${roles.join(', ')}]. Your current role is '${req.user.role}'`
      });
    }

    next();
  };
};

/**
 * Middleware for optional authentication.
 * Populates req.user if a valid Bearer token is provided, but does not block requests without token.
 */
const optionalAuth = async (req, res, next) => {
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      if (token) {
        const decoded = verifyToken(token);
        req.user = await resolveUserFromToken(decoded);
      }
    } catch (e) {
      // Ignore token verification errors for optional auth
      req.user = null;
    }
  }
  return next();
};

// Role-specific convenience middleware
const isCandidate = authorize('candidate', 'admin');
const isRecruiter = authorize('recruiter', 'admin');
const isAdmin = authorize('admin');

module.exports = {
  protect,
  optionalAuth,
  authorize,
  isCandidate,
  isRecruiter,
  isAdmin
};
