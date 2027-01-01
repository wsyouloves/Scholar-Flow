const Router = require('@koa/router');
const router = new Router();
const authController = require('../controllers/auth');
const authMiddleware = require('../middlewares/auth');

// Public routes
router.post('/api/auth/wechat-login', authController.wechatLogin);
router.post('/api/auth/login', authController.studentLogin);

// Protected routes
router.get('/api/auth/profile', authMiddleware, authController.getProfile);
router.put('/api/auth/profile', authMiddleware, authController.updateProfile);

module.exports = router;
