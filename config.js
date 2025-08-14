const fs = require("fs");

//const MQTT_BROKER_URL = "mqtt://stnaasfel015:31500"; // Broker MQTT
const MQTT_BROKER_URL = "mqtt://DTNAASALW009:49530"; // Broker MQTT

// Ruta del archivo JSON que almacena las herramientas
const TOOLS_FILE = "./tools.json";

// Función para cargar las herramientas desde el archivo JSON
function loadTools() {
  try {
    if (fs.existsSync(TOOLS_FILE)) {
      const data = fs.readFileSync(TOOLS_FILE, "utf-8");
      return JSON.parse(data);
    } else {
      return [];
    }
  } catch (error) {
    console.error("❌ Error cargando tools.json:", error);
    return [];
  }
}

// Función para guardar las herramientas en el archivo JSON
function saveTools(tools) {
  try {
    fs.writeFileSync(TOOLS_FILE, JSON.stringify(tools, null, 2), "utf-8");
    console.log("✅ tools.json actualizado!");
  } catch (error) {
    console.error("❌ Error guardando tools.json:", error);
  }
}

// Cargar herramientas al iniciar
let tools = loadTools();

// Definición de propiedades para cada herramienta
const properties = [
  { name: "parameterSetName", defaultValue: "" },
  { name: "torqueValuesUnit", defaultValue: "" },
  { name: "torqueControllerName", defaultValue: "" },
  { name: "strategy", defaultValue: "" },
  { name: "tighteningStatus", defaultValue: "" },
  { name: "torqueStatus", defaultValue: "" },
  { name: "angleStatus", defaultValue: "" },
  { name: "rundownAngleStatus", defaultValue: "" },
  { name: "currentMonitoringStatus", defaultValue: "" },
  { name: "selftapStatus", defaultValue: "" },
  { name: "torqueMinLimit", defaultValue: 0 },
  { name: "torqueMaxLimit", defaultValue: 0 },
  { name: "torqueFinalTarget", defaultValue: 0 },
  { name: "torque", defaultValue: 0 },
  { name: "angleMin", defaultValue: 0 },
  { name: "angleMax", defaultValue: 0 },
  { name: "finalAngleTarget", defaultValue: 0 },
  { name: "angle", defaultValue: 0 },
  { name: "rundownAngleMin", defaultValue: 0 },
  { name: "rundownAngleMax", defaultValue: 0 },
  { name: "rundownAngle", defaultValue: 0 },
  { name: "currentMonitoringMin", defaultValue: 0 },
  { name: "currentMonitoringMax", defaultValue: 0 },
  { name: "currentMonitoringValue", defaultValue: 0 },
  { name: "selftapMin", defaultValue: 0 },
  { name: "selftapMax", defaultValue: 0 },
  { name: "selftapTorque", defaultValue: 0 },
  { name: "toolSerialNumber", defaultValue: "" }
];

// Objeto global para almacenar los últimos valores de apriete de cada herramienta
const lastTighteningValues = {};

module.exports = {
  MQTT_BROKER_URL,
  tools,
  properties,
  lastTighteningValues,
  saveTools
};
