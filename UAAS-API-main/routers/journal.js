const Router = require('@koa/router');
const router = new Router();
const journalController = require('../controllers/journal');
const authHandler = require('../middlewares/auth');

// All journal routes require auth
router.use(authHandler);

router.get('/journals/list', journalController.getJournalsList);
router.get('/journals/recommend', journalController.getRecommendByCourses);
router.get('/journals/personalized', journalController.getPersonalizedRecommend);

module.exports = router;
