const API_URL = `${(location.hostname === "localhost" || location.hostname === "127.0.0.1" || /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(location.hostname)) ? (location.protocol === "https:" ? location.origin : "http://" + location.hostname + ":5000") : "https://fleet-manager-o3ma.onrender.com"}/api/vehicles`;

// Get all vehicles
async function getVehicles() {
  const res = await fetch(API_URL);
  return await res.json();
}

// Get single vehicle
async function getVehicle(id) {
  const res = await fetch(`${API_URL}/${id}`);
  return await res.json();
}

async function getAllFuel() {
    const res = await fetch(FUEL_API);
    return await res.json();
}