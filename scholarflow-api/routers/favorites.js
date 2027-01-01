const Router = require('@koa/router');
const router = new Router();
const favoritesController = require('../controllers/favorites');
const authMiddleware = require('../middlewares/auth');

router.use(authMiddleware);

router.get('/api/favorites', favoritesController.getFavorites);
router.post('/api/favorites', favoritesController.addFavorite);
router.delete('/api/favorites/:id', favoritesController.removeFavorite);
router.get('/api/favorites/check', favoritesController.checkFavorites);

module.exports = router;
