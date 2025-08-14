const openProtocol = require('node-open-protocol');
const eventCodes = require('./EventCode.json'); // Asegúrate de que la ruta al JSON es correcta
const { publishToolUpdate } = require('./mqttClient');

const options = {
  linkLayerActivate: undefined,
  genericMode: true,
  keepAlive: 10000,
  rawData: false,
  timeOut: 3000,
  retryTimes: 3,
  disableMidParsing: {}
};

const errorCodeClients = {};

// Estructura para almacenar claves de eventos procesados por herramienta
const processedEvents = {};

/**
 * Busca la información del evento en el JSON.
 * @param {string} alarmCode Código de alarma recibido.
 * @returns {object|null} Objeto con detalles del evento o null si no se encuentra.
 */
function getEventInfo(alarmCode) {
  const event = eventCodes.find(e => e.Codigo === alarmCode || e.Código === alarmCode);
  if (event) {
    return {
      nombre: event.Nombre || event.Evento || 'Desconocido',
      tipo: event.Tipo || event.Evento || 'Desconocido',
      descripcion: event.Descripción || event.Descripcion || 'Sin descripción',
      procedimiento: event.Procedimiento || 'N/A'
    };
  }
  return null;
}

/**
 * Inicia la conexión con la herramienta y configura los eventos.
 * @param {Object} tool Objeto con { ip, port, name }
 */
function startConnection(tool) {
  const { ip, port, name } = tool;
  console.log(`Conectando a error codes en ${ip}:${port} para ${name}...`);

  // Asegurar que existe el contenedor de eventos procesados para esta herramienta
  if (!processedEvents[name]) {
    processedEvents[name] = new Map();
  }

  const op = openProtocol.createClient(port, ip, options);

  op.on('connect', () => {
    console.log(`Conectado correctamente para ${name}.`);
    // Envía MID008 con el payload que contiene el MID1000 para escuchar eventos
    op.sendMid(8, { 
      revision: 1, 
      payload: {
        midNumber: 1000,
        revision: 1,
        dataLength: 0,
        extraData: ""
      }
    });
  });

  op.on('data', (rawMsg) => {
    const result = { alarmCode: null, dateTime: null, error: null, eventInfo: null };

    console.log(`Raw message for ${name}:`, rawMsg);

    if (rawMsg?.payload) {
      const fullData = rawMsg.payload.toString();
      console.log(`Payload raw for ${name}:`, fullData);
      
      if (fullData.length >= 24) {
        result.alarmCode = fullData.substring(1, 5).trim();
        result.dateTime = fullData.substring(5, 24).trim();

        // Obtener información adicional del evento
        const eventInfo = getEventInfo(result.alarmCode);
        if (eventInfo) {
          result.eventInfo = {
            nombre: eventInfo.nombre,
            tipo: eventInfo.tipo
          };
        }
      } else {
        result.error = "Datos insuficientes";
      }
    } else {
      result.error = "Payload inválido";
    }

    const output = {
      alarmCode: result.alarmCode,
      dateTime: result.dateTime,
      eventName: result.eventInfo ? result.eventInfo.nombre : 'Código no encontrado',
      eventType: result.eventInfo ? result.eventInfo.tipo : 'Desconocido',
      error: result.error
    };

    console.log(`Processed output for ${name}:`, JSON.stringify(output, null, 2));

    // Crear una clave única para el evento
    const eventKey = `${output.alarmCode}-${output.dateTime}-${output.error}`;
    if (processedEvents[name].has(eventKey)) {
      console.log(`Evento duplicado detectado para ${name} (key: ${eventKey}). Se ignora.`);
      return;
    }
    // Guardar la clave para evitar duplicados por un corto período
    processedEvents[name].set(eventKey, Date.now());
    // Eliminar la clave después de 1 segundo para permitir futuros eventos
    setTimeout(() => {
      processedEvents[name].delete(eventKey);
    }, 1000);

    // No enviar a MQTT si no se obtuvo información válida (eventName o eventType tienen valores por defecto)
    if (output.eventName === 'Código no encontrado' || output.eventType === 'Desconocido') {
      console.log(`Mensaje descartado para ${name} por no tener información de evento válida.`);
    } else {
      // Publicar vía MQTT y luego cerrar la conexión para reiniciar el proceso
      publishToolUpdate(name, output);
      console.log(`Mensaje enviado para ${name}. Cerrando conexión para reiniciar.`);
      // Cerramos la conexión tras un pequeño retraso (para asegurar el envío)
      setTimeout(() => {
        op.close();
      }, 50);
    }
  });

  op.on('error', (err) => {
    console.error(`Error en error codes para ${name}:`, err.message);
  });

  op.on('close', () => {
    console.log(`Conexión cerrada para ${name}.`);
    delete errorCodeClients[name];
    // Si la conexión no fue cerrada voluntariamente, reintentar la conexión
    if (!op.isUnsubscribed) {
      console.log(`Reintentando conexión en 500 ms para ${name}...`);
      setTimeout(() => {
        subscribeToErrorCodes(tool);
      }, 500);
    } else {
      console.log(`Conexión cerrada voluntariamente para ${name}.`);
    }
  });

  op.on('end', () => {
    console.log(`Conexión terminada para ${name}.`);
    delete errorCodeClients[name];
    // Si la conexión no fue terminada voluntariamente, reintentar la conexión
    if (!op.isUnsubscribed) {
      console.log(`Reintentando conexión en 500 ms para ${name}...`);
      setTimeout(() => {
        subscribeToErrorCodes(tool);
      }, 500);
    } else {
      console.log(`Conexión terminada voluntariamente para ${name}.`);
    }
  });

  // Almacenar la conexión activa
  errorCodeClients[name] = op;
}

/**
 * Suscribe a los error codes para una herramienta.
 * @param {Object} tool Objeto con { ip, port, name }
 */
async function subscribeToErrorCodes(tool) {
  const { name } = tool;
  if (errorCodeClients[name]) {
    console.log(`Ya existe una conexión de error codes para la herramienta ${name}.`);
    return;
  }
  startConnection(tool);
}

/**
 * Desuscribe y cierra la conexión de error codes para una herramienta.
 * @param {Object} tool Objeto con { name }
 */
function unsubscribeFromErrorCodes(tool) {
  const { name } = tool;
  const op = errorCodeClients[name];
  if (op) {
    // Marcar la conexión como cerrada voluntariamente para evitar reintentos automáticos
    op.isUnsubscribed = true;
    op.close();
    console.log(`Desuscripción y cierre de conexión solicitado para ${name}.`);
  } else {
    console.log(`No hay conexión activa para ${name} que desuscribir.`);
  }
}

module.exports = {
  subscribeToErrorCodes,
  unsubscribeFromErrorCodes,
  errorCodeClients
};
