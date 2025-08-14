// restServer.js
const express = require("express");
const bodyParser = require("body-parser");
const { tools, saveTools, properties, lastTighteningValues } = require("./config");
const { unsubscribeTool, subscribeToTool } = require("./subscription");
const { subscribeToErrorCodes, unsubscribeFromErrorCodes } = require("./errorCodesSub");
const { notifyDefaultValues } = require("./mqttClient");

const app = express();
const port = 3000;

app.use(bodyParser.json());

// GET /tools - Obtener la lista de herramientas
app.get("/tools", (req, res) => {
  res.json(tools);
});

// POST /tools - Agregar una nueva herramienta
app.post("/tools", async (req, res) => {
  try {
    const { ip, port: toolPort, name } = req.body;
    if (!ip || !toolPort || !name) {
      return res.status(400).json({ error: "Se requieren los campos ip, port y name" });
    }
    if (tools.find(tool => tool.name === name)) {
      return res.status(400).json({ error: "Ya existe una herramienta con ese nombre" });
    }
    
    const newTool = { ip, port: toolPort, name };

    // Agregar la nueva herramienta a la lista y guardarla en tools.json
    tools.push(newTool);
    saveTools(tools);

    // Inicializar y publicar los valores por defecto para la herramienta vía MQTT
    notifyDefaultValues(newTool.name, properties, lastTighteningValues);

    // Iniciar la suscripción para la nueva herramienta (datos y error codes)
    await subscribeToTool(newTool);
    await subscribeToErrorCodes(newTool);
    
    console.log(`✅ Herramienta ${name} integrada dinámicamente y valores por defecto publicados.`);
    
    res.status(201).json(newTool);
  } catch (error) {
    console.error("Error en POST /tools:", error);
    res.status(500).json({ error: "Error interno al agregar la herramienta." });
  }
});
  
// PUT /tools/:name - Actualizar una herramienta
app.put("/tools/:name", async (req, res) => {
  try {
    const toolName = req.params.name;
    const { ip, port: toolPort, name: newName } = req.body;

    const toolIndex = tools.findIndex(tool => tool.name === toolName);
    if (toolIndex === -1) {
      return res.status(404).json({ error: "Herramienta no encontrada" });
    }

    const oldTool = tools[toolIndex];

    // Si se modifican parámetros críticos (ip, port) o el nombre, desconectar la herramienta
    if (
      (ip && ip !== oldTool.ip) ||
      (toolPort && toolPort !== oldTool.port) ||
      (newName && newName !== oldTool.name)
    ) {
      await unsubscribeTool(oldTool.name);
      await unsubscribeFromErrorCodes({ name: oldTool.name });
      console.log(`✅ Conexión de la herramienta ${oldTool.name} cerrada por cambio en la configuración.`);
    }

    // Actualizamos la herramienta en la lista
    const updatedTool = {
      ip: ip || oldTool.ip,
      port: toolPort || oldTool.port,
      name: newName || oldTool.name,
    };
    tools[toolIndex] = updatedTool;
    saveTools(tools);

    // Publicar nuevamente los valores por defecto para la herramienta
    notifyDefaultValues(updatedTool.name, properties, lastTighteningValues);

    // Re-suscribir la herramienta con la configuración actualizada (datos y error codes)
    await subscribeToTool(updatedTool);
    await subscribeToErrorCodes(updatedTool);

    console.log(`✅ Herramienta ${updatedTool.name} actualizada dinámicamente.`);
    res.json(updatedTool);
  } catch (error) {
    console.error("Error en PUT /tools/:name:", error);
    res.status(500).json({ error: "Error interno al actualizar la herramienta." });
  }
});
  
// DELETE /tools/:name - Eliminar una herramienta
app.delete("/tools/:name", async (req, res) => {
  try {
    const toolName = req.params.name;
    const toolIndex = tools.findIndex(tool => tool.name === toolName);
    if (toolIndex === -1) {
      return res.status(404).json({ error: "Herramienta no encontrada" });
    }

    // Eliminar la herramienta de la lista y guardar la configuración
    const removedTool = tools.splice(toolIndex, 1)[0];
    saveTools(tools);

    // Desuscribir la herramienta (cerrar conexión de datos y error codes)
    await unsubscribeTool(toolName);
    await unsubscribeFromErrorCodes({ name: toolName });

    console.log(`✅ Herramienta ${toolName} eliminada dinámicamente.`);
    res.json({ message: "Herramienta eliminada", tool: removedTool });
  } catch (error) {
    console.error("Error en DELETE /tools/:name:", error);
    res.status(500).json({ error: "Error interno al eliminar la herramienta." });
  }
});

app.listen(port, () => {
  console.log(`✅ Servidor REST API corriendo en el puerto ${port}`);
});

module.exports = app;
