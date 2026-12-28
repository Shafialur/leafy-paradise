const { Router } = require('express');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const products = require('../controllers/adminProductController');
const categories = require('../controllers/adminCategoryController');
const orders = require('../controllers/adminOrderController');
const { uploadImage } = require('../controllers/uploadController');
const offers = require('../controllers/offerController');
const visits = require('../controllers/visitController');

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/stats', orders.getStats);
router.get('/visitors', visits.getVisitorStats);

router.get('/products', products.listProducts);
router.get('/products/:id', products.getProduct);
router.post('/products', products.createProduct);
router.patch('/products/:id', products.updateProduct);
router.delete('/products/:id', products.deleteProduct);

router.get('/categories', categories.listCategories);
router.post('/categories', categories.createCategory);
router.patch('/categories/:id', categories.updateCategory);
router.delete('/categories/:id', categories.deleteCategory);

router.post('/upload', upload.single('image'), uploadImage);

router.get('/offers', offers.adminListOffers);
router.post('/offers', offers.createOffer);
router.patch('/offers/:id', offers.updateOffer);
router.delete('/offers/:id', offers.deleteOffer);

router.get('/orders/export', orders.exportOrders);
router.get('/orders', orders.listOrders);
router.patch('/orders/:id', orders.updateOrder);
router.patch('/orders/:id/status', orders.updateOrderStatus);

module.exports = router;
