const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const wishlist = require('../controllers/wishlistController');
const cart = require('../controllers/cartController');
const orders = require('../controllers/orderController');

const router = Router();

router.use(['/wishlist', '/cart', '/orders'], requireAuth);

router.get('/wishlist', wishlist.getWishlist);
router.post('/wishlist', wishlist.toggleWishlist);

router.get('/cart', cart.getCart);
router.post('/cart', cart.addToCart);
router.patch('/cart/:productId', cart.updateCartItem);
router.delete('/cart/:productId', cart.removeCartItem);

router.get('/orders', orders.listMyOrders);
router.post('/orders', orders.createOrder);

module.exports = router;
