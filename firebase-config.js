// Public Firebase web-app settings. Replace these values from Firebase Console.
// These identifiers are public; never place a service-account key or app secret here.
export const firebaseConfig = {
  apiKey: "AIzaSyDUazD-uVLPC3wOLkPZKcFpkuxL2wl7MqY",
  authDomain: "el-reda-3623c.firebaseapp.com",
  projectId: "el-reda-3623c",
  storageBucket: "el-reda-3623c.firebasestorage.app",
  messagingSenderId: "32812679944",
  appId: "1:32812679944:web:f00022e7316ef6b48522bd"
};

export const firebaseReady = Object.values(firebaseConfig).every(value =>
  typeof value === "string" && value.length > 0 && !value.startsWith("YOUR_")
);
