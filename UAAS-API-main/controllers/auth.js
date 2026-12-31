const axios = require('axios');
const { getDb, saveDb } = require('../database/connection');
const { signToken } = require('../middlewares/auth');

// WeChat mini-program app config
const WECHAT_APPID = process.env.WECHAT_APPID || '';
const WECHAT_SECRET = process.env.WECHAT_SECRET || '';

// POST /api/auth/wechat-login
async function wechatLogin(ctx, next) {
  const { code, nickname, avatar_url } = ctx.request.body;

  if (!code) {
    ctx.errMsg = '登录凭证code不能为空';
    return next();
  }

  let openid;
  let unionid = '';

  if (WECHAT_APPID && WECHAT_SECRET) {
    // Real WeChat code exchange
    try {
      const res = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
        params: {
          appid: WECHAT_APPID,
          secret: WECHAT_SECRET,
          js_code: code,
          grant_type: 'authorization_code'
        }
      });
      if (res.data.errcode) {
        ctx.errMsg = '微信登录失败: ' + (res.data.errmsg || '未知错误');
        return next();
      }
      openid = res.data.openid;
      unionid = res.data.unionid || '';
    } catch (err) {
      ctx.errMsg = '微信服务调用失败';
      return next();
    }
  } else {
    // Dev mode: use code directly as openid
    openid = code.startsWith('test_') ? code : 'test_openid_' + code.slice(0, 8);
  }

  try {
    const db = await getDb();

    // Find or create user
    const existing = db.exec("SELECT id, openid, nickname, avatar_url, school_id, student_id FROM users WHERE openid = ?", [openid]);
    let user;

    if (existing.length > 0 && existing[0].values.length > 0) {
      user = existing[0].values[0];
      // Update profile if provided
      if (nickname || avatar_url) {
        db.run(
          "UPDATE users SET nickname = COALESCE(?, nickname), avatar_url = COALESCE(?, avatar_url), updated_at = datetime('now', 'localtime') WHERE openid = ?",
          [nickname || null, avatar_url || null, openid]
        );
      }
      user = {
        id: user[0],
        openid: user[1],
        nickname: nickname || user[2],
        avatar_url: avatar_url || user[3],
        school_id: user[4],
        student_id: user[5]
      };
    } else {
      db.run(
        "INSERT INTO users (openid, unionid, nickname, avatar_url) VALUES (?, ?, ?, ?)",
        [openid, unionid, nickname || '', avatar_url || '']
      );
      const idResult = db.exec("SELECT last_insert_rowid()");
      const newId = idResult[0].values[0][0];
      user = {
        id: newId,
        openid,
        nickname: nickname || '',
        avatar_url: avatar_url || '',
        school_id: '',
        student_id: ''
      };
    }
    saveDb();

    const token = signToken({
      id: user.id,
      openid: user.openid
    });

    ctx.result = {
      token,
      user: {
        id: user.id,
        nickname: user.nickname,
        avatar_url: user.avatar_url,
        school_id: user.school_id,
        student_id: user.student_id
      }
    };
  } catch (err) {
    console.error('wechatLogin error:', err);
    ctx.errMsg = '登录服务异常: ' + err.message;
  }

  return next();
}

// GET /api/auth/profile
async function getProfile(ctx, next) {
  const userId = ctx.state.user.id;
  const db = await getDb();
  const result = db.exec(
    "SELECT id, openid, nickname, avatar_url, school_id, student_id FROM users WHERE id = ?",
    [userId]
  );

  if (result.length === 0 || result[0].values.length === 0) {
    ctx.errMsg = '用户不存在';
    return next();
  }

  const u = result[0].values[0];
  ctx.result = {
    id: u[0], openid: u[1], nickname: u[2], avatar_url: u[3],
    school_id: u[4], student_id: u[5]
  };
  return next();
}

// PUT /api/auth/profile
async function updateProfile(ctx, next) {
  const userId = ctx.state.user.id;
  const { nickname, avatar_url, school_id, student_id } = ctx.request.body;
  const db = await getDb();

  db.run(
    `UPDATE users SET
      nickname = COALESCE(?, nickname),
      avatar_url = COALESCE(?, avatar_url),
      school_id = COALESCE(?, school_id),
      student_id = COALESCE(?, student_id),
      updated_at = datetime('now', 'localtime')
    WHERE id = ?`,
    [nickname || null, avatar_url || null, school_id || null, student_id || null, userId]
  );
  saveDb();

  const result = db.exec("SELECT id, openid, nickname, avatar_url, school_id, student_id FROM users WHERE id = ?", [userId]);
  const u = result[0].values[0];
  ctx.result = {
    id: u[0], openid: u[1], nickname: u[2], avatar_url: u[3],
    school_id: u[4], student_id: u[5]
  };
  return next();
}

// POST /api/auth/login — legacy student-ID login (for backward compatibility)
async function studentLogin(ctx, next) {
  const { stuId, password } = ctx.request.body;
  if (!stuId || !password) {
    ctx.errMsg = '学号和密码不能为空';
    return next();
  }

  // Dev/test: accept test/test
  if (stuId === 'test' && password === '123456') {
    const db = await getDb();
    const existing = db.exec("SELECT id FROM users WHERE openid = ?", ['test_openid']);
    let userId;

    if (existing.length > 0 && existing[0].values.length > 0) {
      userId = existing[0].values[0][0];
    } else {
      db.run("INSERT INTO users (openid, nickname, student_id) VALUES (?, ?, ?)", ['test_openid', '测试用户', stuId]);
      userId = db.exec("SELECT last_insert_rowid()")[0].values[0][0];
      saveDb();
    }

    const token = signToken({ id: userId, openid: 'test_openid' });
    ctx.result = { token, user: { id: userId, nickname: '测试用户', student_id: stuId } };
    return next();
  }

  ctx.errMsg = '账号或密码错误';
  return next();
}

module.exports = { wechatLogin, getProfile, updateProfile, studentLogin };
