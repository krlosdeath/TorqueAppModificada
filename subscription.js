const openProtocol = require("node-open-protocol");
const { lastTighteningValues, properties } = require("./config");
const { publishToolUpdate } = require("./mqttClient");
const { requestCycleData } = require("./cycles");

let toolClients = {};

// Función para suscribirse a una herramienta
async function subscribeToTool(tool) {
  const { ip, port, name } = tool;

  if (toolClients[name]) {
    console.log(`La herramienta ${name} ya tiene una conexión activa. Se usará la conexión existente.`);
    return;
  }

  console.log(`\nConectando al controlador en ${ip}:${port}...`);

  let op = openProtocol.createClient(port, ip, () => {
    op.isConnected = true;
    console.log(`✅ Conectado (Open Protocol) a ${ip}:${port}!`);
    publishToolUpdate(name, { Connectivity: "true" });
  });

  toolClients[name] = op;

  op.on("error", (error) => {
    op.isConnected = false;
    publishToolUpdate(name, { Connectivity: "false" });
    console.error(`❌ [${name}] Error en Open Protocol:`, error);
  });

  try {
    // Suscripción al mid "lastTightening"
    const midGroup = "lastTightening";
    console.log(`📡 [${name}] Suscribiéndose a: ${midGroup}...`);
    await op.subscribe(midGroup);

    lastTighteningValues[name] = {};
    properties.forEach(prop => {
      lastTighteningValues[name][prop.name] = prop.defaultValue;
    });

    op.on(midGroup, (data) => {
      if (data && data.payload) {
        const payload = data.payload;
        properties.forEach(prop => {
          if (payload.hasOwnProperty(prop.name)) {
            lastTighteningValues[name][prop.name] = payload[prop.name];
          }
        });

        // Generar un estado simplificado basado en tighteningErrorStatus
        if (Array.isArray(payload.tighteningErrorStatus)) {
          const triggerStatus = payload.tighteningErrorStatus.includes("Trigger lost")
            ? "Trigger lost"
            : "Trigger Okay";
          lastTighteningValues[name].triggerStatus = triggerStatus;
        }

        // Se publica la actualización recibida en lastTightening
        publishToolUpdate(name, lastTighteningValues[name]);
        requestCycleData(tool);
      }
    });

    // --- Parámetros extras para relayFunction ---
    const reverse = {
      revision: 1,
      payload: "022"
    };

    const running = {
      revision: 1,
      payload: "026"
    };

    try {
      await op.subscribe("relayFunction", reverse);
      await op.subscribe("relayFunction", running);
      console.log(`✅ [${name}] Suscripción exitosa a relayFunction con parámetros extras!`);
    } catch (err) {
      console.error(`❌ [${name}] Error al suscribirse a relayFunction:`, err);
    }

    // Manejo de eventos para relayFunction con publicación vía MQTT
    op.on("relayFunction", (data) => {
      if (data && data.payload) {
        let update = {};
        // Se publica el payload recibido (como string) para que pueda ser interpretado por el receptor
        update.relayPayload = data.payload;

        // Interpretación del payload
        if (data.payload === "01026020") {
          console.log("Received data on subscribe: Motor Detenido");
          update.relayStatus = "Motor Detenido";
        } else if (data.payload === "01026021") {
          console.log("Received data on subscribe: Motor Funcionando");
          update.relayStatus = "Motor Funcionando";
        } else if (data.payload === "01022020") {
          console.log("Received data on subscribe: Selector de Giro Horario");
          update.relayStatus = "Selector de Giro Horario";
        } else if (data.payload === "01022021") {
          console.log("Received data on subscribe: Reversa Seleccionada");
          update.relayStatus = "Reversa Seleccionada";
        } else {
          console.log("Received data on subscribe (relayFunction):", data.payload);
          update.relayStatus = data.payload;
        }

        // Se publica la actualización vía MQTT
        publishToolUpdate(name, update);
      }
    });
    // ------------------------------------------------

    // Publicación periódica del estado de conectividad
    const connectivityInterval = setInterval(() => {
      const state = op.isConnected ? "true" : "false";
      publishToolUpdate(name, { Connectivity: state });
      console.log(`🔔 [${name}] Publicando estado de conectividad: "${state}"`);
    }, 30000);

    op.connectivityInterval = connectivityInterval;
    console.log(`✅ [${name}] Suscripción exitosa a ${midGroup}!`);
  } catch (err) {
    console.error(`❌ [${name}] Error en la suscripción:`, err);
  }
}

// Función para desuscribir y cerrar la conexión de una herramienta
function unsubscribeTool(toolName) {
  return new Promise((resolve) => {
    const client = toolClients[toolName];
    if (client) {
      client.removeAllListeners();

      let resolved = false;
      const timeout = setTimeout(() => {
        if (!resolved) {
          console.warn(`Timeout al cerrar la conexión de la herramienta ${toolName}. Forzando la desconexión.`);
          delete toolClients[toolName];
          resolved = true;
          resolve();
        }
      }, 5000);

      if (typeof client.close === "function") {
        client.close(() => {
          if (!resolved) {
            clearTimeout(timeout);
            console.log(`✅ Se desuscribió y cerró la conexión para la herramienta ${toolName}.`);
            delete toolClients[toolName];
            resolved = true;
            resolve();
          }
        });
      } else {
        clearTimeout(timeout);
        console.log(`✅ Se desuscribió (sin callback) la herramienta ${toolName}.`);
        delete toolClients[toolName];
        resolve();
      }
    } else {
      console.warn(`⚠️ No se encontró conexión para la herramienta ${toolName}.`);
      resolve();
    }
  });
}

module.exports = { subscribeToTool, unsubscribeTool, toolClients };
