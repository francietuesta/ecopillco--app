const { createRequestHandler } = require('@expo/router/server');
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Servir archivos estáticos del cliente
app.use(express.static(path.join(__dirname, 'dist', 'client')));

// Manejar solicitudes SSR con el manejador oficial de Expo Router
const handler = createRequestHandler({
  build: path.join(__dirname, 'dist', 'server'),
});

app.all('*', handler);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`EcoPillco server running on port ${PORT}`);
});
