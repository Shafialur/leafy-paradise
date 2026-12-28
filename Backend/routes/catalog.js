const express = require('express');

const { Router } = express;
const { listCategories } = require('../controllers/categoryController');
const { listProducts, getProduct } = require('../controllers/productController');
const { listOffers } = require('../controllers/offerController');
const { recordVisit } = require('../controllers/visitController');

const router = Router();

router.get('/categories', listCategories);
router.get('/offers', listOffers);
router.get('/products', listProducts);
router.get('/products/:slug', getProduct);

// Visitor counting. The shop sends plain text here, so the browser needs no CORS preflight.
router.post('/visits', express.text({ type: 'text/plain', limit: '2kb' }), recordVisit);

module.exports = router;
