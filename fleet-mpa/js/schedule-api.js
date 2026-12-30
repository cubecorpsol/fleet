const SCHEDULE_API_URL =`${(location.hostname === "localhost" || location.hostname === "127.0.0.1" || /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(location.hostname)) ? (location.protocol === "https:" ? location.origin : "http://" + location.hostname + ":5000") : ""}/api/schedule`;

// Save Schedule
async function addSchedule(scheduleData) {
    const res = await fetch(SCHEDULE_API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(scheduleData)
    });

    return await res.json();
}

// Get All Schedule
async function getSchedule() {
    const res = await fetch(SCHEDULE_API_URL);
    return await res.json();
}

// Global
window.addSchedule = addSchedule;
window.getSchedule = getSchedule;

async function getScheduleHistory(vehicleId, category) {
    const query = new URLSearchParams({
        vehicleId,
        category
    });

    const res = await fetch(
        `${SCHEDULE_API_URL}/history?${query}`,
        { cache: "no-store" }
    );

    if (!res.ok) {
        throw new Error("History API: " + res.status);
    }

    return await res.json();
}

window.getScheduleHistory = getScheduleHistory;
