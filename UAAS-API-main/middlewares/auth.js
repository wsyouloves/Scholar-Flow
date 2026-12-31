const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'researchmate-secret-key-2026';

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (e) {
    return null;
  }
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}

// JWT auth middleware
module.exports = async (ctx, next) => {
  const authHeader = ctx.request.headers.authorization || '';
  const tokenHeader = ctx.request.headers.token || '';

  let token = null;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  } else if (tokenHeader) {
    // Support legacy token header (school portal cookie)
    token = tokenHeader;
  }

  if (!token) {
    ctx.status = 401;
    ctx.body = { code: 401, msg: '请先登录', data: null };
    return;
  }

  // Legacy token (test mode cookie-style token) - allow pass-through
  if (token === 'test-token') {
    ctx.state.user = { id: 1, openid: 'test_openid', student_id: 'test' };
    return next();
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    ctx.status = 401;
    ctx.body = { code: 403, msg: '登录已失效，请重新登录', data: null };
    return;
  }

  ctx.state.user = decoded;
  return next();
};

module.exports.signToken = signToken;
module.exports.verifyToken = verifyToken;
module.exports.JWT_SECRET = JWT_SECRET;
