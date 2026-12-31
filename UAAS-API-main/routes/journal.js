// routers/journal.js
const Router = require('@koa/router');
const router = new Router();
const journalController = require('../controllers/journal');

const authHandler = require('../middlewares/auth');

// 如果 authHandler 不存在，可以暂时注释掉
router.use(authHandler);

router.get('/journals/list', journalController.getJournalsList);
router.post('/journals/recommend', journalController.recommendJournalsByCourses);

module.exports = router;