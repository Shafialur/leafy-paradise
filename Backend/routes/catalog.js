const { Router } = require('express');
const { listCategories } = require('../controllers/categoryController');
const { listProducts, getProduct } = require('../controllers/productController');
const { listOffers } = require('../controllers/offerController');

const router = Router();

router.get('/categories', listCategories);
router.get('/offers', listOffers);
router.get('/products', listProducts);
router.get('/products/:slug', getProduct);

module.exports = router;
