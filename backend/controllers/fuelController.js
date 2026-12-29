const db = require("../config/firebase");

// Add Fuel Entry
const addFuel = async (req, res) => {
  try {
    const {id, ...input}=req.body;
    const start=Number(input.startOdo), end=Number(input.endOdo), ev=input.units!=null;
    const quantity=Number(ev?input.units:input.litres), rate=Number(input.rate);
    if(!input.vehicleId || !/^\d{4}-\d{2}-\d{2}$/.test(input.date||'') || ![start,end,quantity,rate].every(Number.isFinite) || start<0 || end<=start || quantity<=0 || rate<0) return res.status(400).json({success:false,message:'Invalid entry'});
    const fuelData={...input,startOdo:start,endOdo:end,distance:end-start,rate,cost:Math.round(rate*quantity*100)/100,createdAt:new Date(),...(ev?{units:quantity,efficiency:(end-start)/quantity}:{litres:quantity,mileage:(end-start)/quantity})};
    const docRef=db.collection('fuel').doc();
    const vehicleRef=db.collection('vehicles').doc(input.vehicleId);
    await db.runTransaction(async tx=>{const vehicle=await tx.get(vehicleRef);if(!vehicle.exists)throw Error('Vehicle not found');tx.set(docRef,fuelData);if(end>Number(vehicle.data().odometer||0))tx.update(vehicleRef,{odometer:end});});

    res.status(201).json({
      success: true,
      id: docRef.id,
      message: "Fuel entry added successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get Fuel History
const getFuelHistory = async (req, res) => {
  try {
    const { vehicleId } = req.params;

    const snapshot = await db
      .collection("fuel")
      .where("vehicleId", "==", vehicleId)
      .get();

    const data = [];

    snapshot.forEach((doc) => {
      data.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    res.json({
      success: true,
      data: data.sort((a,b)=>
        String(b.date || '').localeCompare(String(a.date || ''))
        || (b.createdAt?.toMillis?.() || 0)
           - (a.createdAt?.toMillis?.() || 0)
        || Number(b.endOdo || 0) - Number(a.endOdo || 0)
      ),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
// Delete Fuel Entry
const deleteFuel = async (req, res) => {
  try {

    const { id } = req.params;

    await db.collection("fuel").doc(id).delete();

    res.json({
      success: true,
      message: "Fuel entry deleted successfully",
    });

  } catch (error) {

    res.status(500).json({
      success: false,
      message: error.message,
    });

  }
};
const getAllFuel = async (req, res) => {
  try {
    const snapshot = await db.collection("fuel").get();

    const data = [];

    snapshot.forEach((doc) => {
      data.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    res.json({
      success: true,
      data: data.sort((a,b)=>
        String(b.date || '').localeCompare(String(a.date || ''))
        || (b.createdAt?.toMillis?.() || 0)
           - (a.createdAt?.toMillis?.() || 0)
        || Number(b.endOdo || 0) - Number(a.endOdo || 0)
      ),
    });

  } catch (error) {

    res.status(500).json({
      success: false,
      message: error.message,
    });

  }
};

module.exports = {
  addFuel,
  getFuelHistory,
  deleteFuel,
  getAllFuel,
};
