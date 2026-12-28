const DOCUMENT_API_URL = `${(location.hostname === "localhost" || location.hostname === "127.0.0.1" || /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(location.hostname)) ? (location.protocol === "https:" ? location.origin : "http://" + location.hostname + ":5000") : "https://fleet-manager-o3ma.onrender.com"}/api/documents`;
async function getDocument(vehicleId) {
    const res = await fetch(`${DOCUMENT_API_URL}/${vehicleId}`);
    return await res.json();
}

async function saveDocument(data) {
    const res = await fetch(DOCUMENT_API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    });

    return await res.json();
}

async function updateDocument(id, data) {
    const res = await fetch(`${DOCUMENT_API_URL}/${id}`, {
        method: "PUT",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    });

    return await res.json();
}