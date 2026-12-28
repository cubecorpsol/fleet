const API_URL = `${(location.hostname === "localhost" || location.hostname === "127.0.0.1" || /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(location.hostname)) ? (location.protocol === "https:" ? location.origin : "http://" + location.hostname + ":5000") : "https://fleet-manager-o3ma.onrender.com"}/api/vehicles`;

// Add Vehicle
async function addVehicle(vehicle) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(vehicle)
  });

  return await res.json();
}

// Get Vehicles
async function getVehicles() {
  const res = await fetch(API_URL);
  return await res.json();
}
async function updateVehicle(id, vehicle) {

    const res = await fetch(`${API_URL}/${id}`, {

        method: "PUT",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify(vehicle)

    });

    return await res.json();

}
async function deleteVehicle(id) {
  const res = await fetch(`${API_URL}/${id}`, {
    method: "DELETE"
  });

  return await res.json();
}
async function getVehicle(id) {
  const res = await fetch(`${API_URL}/${id}`);
  return await res.json();
}

