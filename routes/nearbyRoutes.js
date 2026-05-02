const express = require('express');
const router = express.Router();

const { getNearbyPlayers } = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

router.get('/', protect, getNearbyPlayers);

module.exports = router;

