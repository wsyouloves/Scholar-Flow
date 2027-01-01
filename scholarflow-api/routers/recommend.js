const Router = require('@koa/router');
const router = new Router();
const recommendController = require('../controllers/recommend');
const authHandler = require('../middlewares/auth');
const eventController = require('../controllers/event');

router.use(authHandler);

router.get('/recommend/meetings', recommendController.getRecommendByCourses);
router.get('/meetings/list', recommendController.getMeetingsList);
router.get('/recommend/personalized', recommendController.getPersonalizedRecommend);

// User behavior event reporting
router.post('/event', eventController.reportEvent);

module.exports = router;
