const Router = require('@koa/router');
const router = new Router();
const templatesController = require('../controllers/templates');

// 模板下载不需要认证（公开内容）
router.get('/templates/latex/:type/:id', templatesController.getLatexTemplate);
router.get('/templates/word/:type/:id', templatesController.getWordTemplate);

module.exports = router;
