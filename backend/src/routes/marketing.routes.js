const express = require("express");
const { generate, inspect } = require("../controllers/marketing.controller");
const asyncHandler = require("../middlewares/asyncHandler.middleware");

const router = express.Router();

router.post("/marketing/generate", asyncHandler(generate));
router.post("/marketing/inspect", asyncHandler(inspect));

module.exports = router;
