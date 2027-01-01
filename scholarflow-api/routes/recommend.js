// routers/recommend.js
const Router = require('@koa/router');
const router = new Router();
const recommendController = require('../controllers/recommend');
const authHandler = require('../middlewares/auth'); // 你已有的认证中间件

router.use(authHandler);
router.get('/recommend/meetings', recommendController.getRecommendByCourses);

// Phase 2 接口（个性化推荐 + 理由生成）
router.get('/recommend/personalized', recommendController.getPersonalizedRecommend);

module.exports = router;