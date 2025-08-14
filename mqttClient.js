// mqttClient.js
const mqtt = require("mqtt");
const { MQTT_BROKER_URL } = require("./config");

let client;

function connectMQTT() {
  const options = {
    will: {
      topic: 'DCTools/Connectivity',
      payload: '"false"', // Se envía "false" entre comillas
      qos: 1,
      retain: true
    }
  };

  client = mqtt.connect(MQTT_BROKER_URL, options);
  
  client.on("connect", () => {
    console.log(`✅ Conectado al broker MQTT en ${MQTT_BROKER_URL}`);
    // Publicar conectividad "true" al conectarse (con comillas)
    client.publish('DCTools/Connectivity', '"true"', { qos: 1, retain: true });
    
    // Cada 30 segundos se envía el "heartbeat"
    setInterval(() => {
      client.publish('DCTools/Connectivity', '"true"', { qos: 1, retain: true });
    }, 30000);
  });

  client.on("error", (err) => {
    console.error("❌ Error en MQTT:", err);
  });
}



/**
 * Publica cada parámetro del objeto de datos en su tópico individual.
 * 
 * Para una herramienta "Puertas RH" y un parámetro "torque", se publicará:
 * Tópico: DCTools/Puertas RH/parameters/torque
 * Mensaje: <valor correspondiente> (si es string, se envía sin comillas)
 */
function publishToolUpdate(toolName, data) {
  if (!client || !client.connected) {
    console.error("❌ Cliente MQTT no conectado.");
    return;
  }
  // Recorremos cada propiedad y la publicamos individualmente
  Object.keys(data).forEach((param) => {
    const topic = `DCTools/${toolName}/parameters/${param}`;
    let message;
    // Si el valor es string, lo publicamos tal cual, sin comillas
    if (typeof data[param] === "string") {
      message = JSON.stringify(data[param]); // Esto añade las comillas
    } else {
      message = JSON.stringify(data[param]);
    }

    client.publish(topic, message, { qos: 1 }, (err) => {
      if (err) {
        console.error(`❌ Error publicando en ${topic}:`, err);
      } else {
        console.log(`📤 Actualización publicada en ${topic}: ${message}`);
      }
    });
  });
}

/**
 * Inicializa los valores por defecto para una herramienta y publica cada uno
 * en su tópico correspondiente.
 */
function notifyDefaultValues(toolName, properties, lastTighteningValues) {
  lastTighteningValues[toolName] = {};
  properties.forEach(prop => {
    lastTighteningValues[toolName][prop.name] = prop.defaultValue;
  });
  publishToolUpdate(toolName, lastTighteningValues[toolName]);
  console.log(`🔔 Valores por defecto publicados para ${toolName}.`);
}

module.exports = {
  connectMQTT,
  publishToolUpdate,
  notifyDefaultValues
};
