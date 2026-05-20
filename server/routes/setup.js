const express = require('express');
const router = express.Router();
const setupController = require('../controllers/setupController');
const { authenticate } = require('../middleware/auth');

router.get('/status', authenticate, setupController.getStatus);
router.post('/initialize', authenticate, setupController.initializeSystem);

module.exports = router;
