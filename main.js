// main.js
const { connectMQTT } = require("./mqttClient");
const { subscribeToTool} = require("./subscription");
const { tools } = require("./config");
const {subscribeToErrorCodes} = require("./errorCodesSub")


// Iniciar el servidor REST
require("./restServer");

// Conectar al broker MQTT
connectMQTT();

(async () => {
  try {
    // Esperar un poco para asegurarse que MQTT esté conectado
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Suscribirse a cada herramienta (para datos y error codes)
    for (const tool of tools) {
      await subscribeToTool(tool);
      await subscribeToErrorCodes(tool);
    }

    console.log("\n=== Todo listo. El broker MQTT y la API REST están disponibles.");
  } catch (error) {
    console.error("Error general en la configuración:", error);
  }
})();
