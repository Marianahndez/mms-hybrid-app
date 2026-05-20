const admin = require("firebase-admin");
const path = require("path");

// Opcional si usas serviceAccountKey.json
const serviceAccount = require("../serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function fixUsers() {
  console.log("Corrigiendo usuarios...");

  const snapshot = await db.collection("users").get();

  let count = 0;

  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();

    const updatePayload = {};

    if (!("sucursales" in data)) {
      updatePayload.sucursales = [];
    }

    if (!("statusAccount" in data)) {
      updatePayload.statusAccount = false;
    }

    if (Object.keys(updatePayload).length > 0) {
      await db.collection("users").doc(docSnap.id).update(updatePayload);
      count++;
    }
  }

  console.log("✔ Usuarios actualizados:", count);
}

fixUsers();
