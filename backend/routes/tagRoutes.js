const express = require('express');
const tagController = require('../controllers/tagController');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.get(
  '/',
  authenticate,
  asyncHandler(tagController.listTags),
);

module.exports = router;
