
const db = require("../config/firebase");

// FLEET_SCHEDULE_HISTORY_V1

const trackedFields = [
    "lastDate",
    "lastOdo",
    "intervalKm",
    "intervalDays"
];

function snapshotValues(data = {}) {
    return Object.fromEntries(
        trackedFields.map(key => [key, data[key] ?? null])
    );
}

const addSchedule = async (req, res) => {
    try {
        const { vehicleId, category } = req.body;

        if (
            typeof vehicleId !== "string" ||
            typeof category !== "string" ||
            !vehicleId.trim() ||
            !category.trim() ||
            vehicleId.includes("/") ||
            category.includes("/")
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid vehicle and category required"
            });
        }

        const docId = `${vehicleId}_${category}`;

        const ref = db.collection("schedule").doc(docId);
        const historyRef = db.collection("scheduleHistory").doc();

        const changed = await db.runTransaction(async tx => {

            const existing = await tx.get(ref);

            const oldData = existing.exists
                ? existing.data()
                : {};

            const now = new Date();

            const previousValues = snapshotValues(oldData);

            const newValues = snapshotValues({
                ...oldData,
                ...req.body
            });

            const hasChanged =
                !existing.exists ||
                trackedFields.some(key =>
                    previousValues[key] !== newValues[key]
                );

            if (!hasChanged) return false;

            tx.set(ref, {
                ...req.body,
                vehicleId,
                category,
                createdAt: oldData.createdAt || now,
                updatedAt: now
            }, { merge: true });

            tx.set(historyRef, {
                scheduleId: docId,
                vehicleId,
                category,
                action: existing.exists ? "Updated" : "Created",
                previousValues: existing.exists
                    ? previousValues
                    : null,
                newValues,
                updatedAt: now
            });

            return true;
        });

        res.json({
            success: true,
            changed,
            message: changed
                ? "Schedule saved successfully"
                : "No changes detected"
        });

    } catch (err) {
        console.error("Schedule save error:", err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

const getSchedule = async (req, res) => {
    try {
        const snapshot = await db
            .collection("schedule")
            .get();

        const data = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        res.json({ success: true, data });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

const getScheduleHistory = async (req, res) => {
    try {
        const { vehicleId, category } = req.query;

        if (
            typeof vehicleId !== "string" ||
            typeof category !== "string" ||
            !vehicleId ||
            !category ||
            vehicleId.includes("/") ||
            category.includes("/")
        ) {
            return res.status(400).json({
                success: false,
                message: "Vehicle and category required"
            });
        }

        const scheduleId = `${vehicleId}_${category}`;

        const snapshot = await db
            .collection("scheduleHistory")
            .where("scheduleId", "==", scheduleId)
            .get();

        const data = snapshot.docs
            .map(doc => {
                const record = doc.data();

                return {
                    id: doc.id,
                    ...record,
                    updatedAt: record.updatedAt?.toDate
                        ? record.updatedAt.toDate().toISOString()
                        : record.updatedAt
                };
            })
            .sort((a, b) =>
                new Date(b.updatedAt) - new Date(a.updatedAt)
            );

        res.json({
            success: true,
            data
        });

    } catch (err) {
        console.error("Schedule history error:", err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

module.exports = {
    addSchedule,
    getSchedule,
    getScheduleHistory
};
