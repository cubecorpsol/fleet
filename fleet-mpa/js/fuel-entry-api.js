const FUEL_API = `${(location.hostname === "localhost" || location.hostname === "127.0.0.1" || /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(location.hostname)) ? (location.protocol === "https:" ? location.origin : "http://" + location.hostname + ":5000") : "https://fleet-manager-o3ma.onrender.com"}/api/fuel`;

async function addFuelEntry(data) {
  const res = await fetch(FUEL_API, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(data)
  });

  return await res.json();
}

async function getFuelHistory(vehicleId) {
  const res = await fetch(`${FUEL_API}/${vehicleId}`);
  return await res.json();
}

// 👇 NEW FUNCTION
async function getAllFuel() {
  const res = await fetch(FUEL_API);
  return await res.json();
}

async function deleteFuelEntry(id) {
  const res = await fetch(`${FUEL_API}/${id}`, {
    method: "DELETE"
  });

  return await res.json();
}