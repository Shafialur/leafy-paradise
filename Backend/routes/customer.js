const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const wishlist = require('../controllers/wishlistController');
const cart = require('../controllers/cartController');
const orders = require('../controllers/orderController');
const payment = require('../controllers/paymentController');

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

// Paying online for an order that is already placed (see paymentController).
router.post('/orders/:code/payment', payment.startPayment);
router.post('/orders/:code/payment/verify', payment.verifyPayment);
router.post('/orders/:code/payment/sync', payment.syncPayment);

module.exports = router;
