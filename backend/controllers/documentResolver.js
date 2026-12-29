const db = require("../config/firebase");

function timestamp(value) {
    if (!value) return 0;
    if (typeof value.toMillis === "function") {
        return value.toMillis();
    }
    if (value._seconds != null) {
        return value._seconds * 1000;
    }
    return new Date(value).getTime() || 0;
}

function documentTime(record) {
    return timestamp(record.updatedAt)
        || timestamp(record.createdAt);
}

function latestDocument(records) {
    return records.slice().sort((a, b) =>
        documentTime(b) - documentTime(a)
        || String(b.id).localeCompare(String(a.id))
    )[0] || null;
}

async function getDocumentMap() {
    const snapshot = await db.collection("documents").get();
    const grouped = new Map();

    snapshot.forEach(doc => {
        const record = {
            ...doc.data(),
            id: doc.id
        };

        if (!record.vehicleId) return;

        const key = String(record.vehicleId);

        if (!grouped.has(key)) {
            grouped.set(key, []);
        }

        grouped.get(key).push(record);
    });

    const result = new Map();

    for (const [id, records] of grouped) {
        result.set(id, latestDocument(records));
    }

    return result;
}

function mergeVehicleDocuments(vehicle, record) {
    if (!record) return vehicle;

    const result = { ...vehicle };

    for (const key of [
        "insurance",
        "puc",
        "fc",
        "documents"
    ]) {
        if (Object.prototype.hasOwnProperty.call(record, key)) {
            result[key] = record[key] ?? {};
        }
    }

    return result;
}

module.exports = {
    latestDocument,
    getDocumentMap,
    mergeVehicleDocuments
};
