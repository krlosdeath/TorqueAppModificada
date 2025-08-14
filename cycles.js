const openProtocol = require("node-open-protocol");
const { publishToolUpdate } = require("./mqttClient");

/**
 * Función para solicitar datos de ciclos y publicarlos vía MQTT.
 * @param {Object} tool - Objeto con { ip, port, name }
 */
function requestCycleData(tool) {
  const { ip, port, name } = tool;
  const options = {
    disableMidParsing: {},
    rawData: true
  };

  // Crear un cliente específico para la solicitud de ciclos
  const opCycles = openProtocol.createClient(port, ip, options);

  opCycles.on("connect", () => {
    console.log(`Conectado a ${name} para obtener datos de ciclos`);
    // Enviar MID 40 para solicitar datos de ciclos (revisión 5)
    opCycles.sendMid(40, { revision: 5, payload: "" }, (err) => {
      if (err) {
        console.error(`Error al enviar MID 40 para ciclos en ${name}:`, err);
      } else {
        console.log(`MID 40 enviado para ciclos en ${name}, esperando respuesta...`);
      }
    });
  });

  opCycles.on("data", (rawMsg) => {
    if (rawMsg.mid === 41 && rawMsg._raw) {
      // Extraer los datos desde el buffer con los offsets definidos y limpiarlos con trim()
      const toolSerialNum = rawMsg._raw.toString('ascii', 22, 36).trim();
      const toolNumTightening = rawMsg._raw.toString('ascii', 38, 48).trim();
      const lastCalibrationDate = rawMsg._raw.toString('ascii', 50, 69).trim();
      const rbuSerial = rawMsg._raw.toString('ascii', 70, 81).trim();
      const lastServiceDate = rawMsg._raw.toString('ascii', 91, 110).trim();
      const tighteningsSinceService = rawMsg._raw.toString('ascii', 112, 122).trim();
      const rawToolType = rawMsg._raw.toString('ascii', 122, 126).trim();

      // Mapeo para determinar el nombre del tipo de herramienta
      const toolMap = {
        "0800": "No Tool",
        "0801": "S-tool",
        "0802": "DS-tool",
        "0803": "Ref. transducer",
        "0804": "ST-tool",
        "0805": "EP-tool",
        "0806": "ETX-tool",
        "0807": "SL-tool",
        "0808": "DL-tool",
        "0809": "IRC Offline",
        "0810": "STB-tool",
        "0811": "QST-tool",
        "0812": "STT-tool",
        "0813": "Stwrench",
        "0814": "ES-tool",
        "0815": "ESB",
        "0816": "SB",
        "0817": "SB+",
        "0818": "PST-tool",
        "0819": "STR-tool",
        "0820": "ETD M",
        "0821": "ETD MC",
        "0822": "ETD MT",
        "0823": "QMC",
        "0824": "QMT",
        "0825": "BCV-RE",
        "0826": "BCP-RE",
        "0827": "E-LIT",
        "0828": "ISB",
        "0829": "ITB",
        "0830": "ITP",
        "0831": "Qshield-C",
        "0832": "DeltaWrench",
        "0833": "STRWrench",
        "0834": "XPBM",
        "0835": "ExBC",
        "0836": "ExD"
      };

      const toolTypeMapped = toolMap[String(rawToolType).padStart(4, '0')] || rawToolType;
      const motorSize = rawMsg._raw.toString('ascii', 127, 129).trim();
      const controllerSoftwareVersion = rawMsg._raw.toString('ascii', 137, 155).trim();
      const toolModel = rawMsg._raw.toString('ascii', 186, 202).trim();

      // Mostrar los datos en consola (opcional)
      console.log(`Datos de ciclos para ${name}:`);
      console.log("Tool Serial Number: ", toolSerialNum);
      console.log("Tool Number of Tightening: ", toolNumTightening);
      console.log("Last Calibration Date: ", lastCalibrationDate);
      console.log("RBU Serial: ", rbuSerial);
      console.log("Last Service Date: ", lastServiceDate);
      console.log("Tightenings Since Service: ", tighteningsSinceService);
      console.log("Tool Type: ", toolTypeMapped);
      console.log("Motor Size: ", motorSize);
      console.log("Controller Software Version: ", controllerSoftwareVersion);
      console.log("Tool Model: ", toolModel);

      // Publicar cada propiedad individualmente, agregando un prefijo "cycle_"
      publishToolUpdate(name, {
        cycle_toolSerialNum: toolSerialNum,
        cycle_toolNumTightening: toolNumTightening,
        cycle_lastCalibrationDate: lastCalibrationDate,
        cycle_rbuSerial: rbuSerial,
        cycle_lastServiceDate: lastServiceDate,
        cycle_tighteningsSinceService: tighteningsSinceService,
        cycle_toolType: toolTypeMapped,
        cycle_motorSize: motorSize,
        cycle_controllerSoftwareVersion: controllerSoftwareVersion,
        cycle_toolModel: toolModel
      });

      // Una vez procesada la respuesta, cerrar la conexión de ciclos
      opCycles.close();
    }
  });

  opCycles.on("error", (err) => {
    console.error(`Error en la conexión de ciclos para ${name}:`, err);
  });

  opCycles.on("close", () => {
    console.log(`Conexión de ciclos cerrada para ${name}.`);
  });
}

module.exports = { requestCycleData };
