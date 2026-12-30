
const express = require("express");

const router = express.Router();

const {
    addSchedule,
    getSchedule,
    getScheduleHistory
} = require("../controllers/scheduleController");

router.post("/", addSchedule);
router.get("/history", getScheduleHistory);
router.get("/", getSchedule);

module.exports = router;
