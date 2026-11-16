const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

// Servir archivos estáticos de la compilación web de Expo (dist/client)
app.use(express.static(path.join(__dirname, 'dist', 'client')));

// Manejo de rutas de SPA (Expo Router)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'client', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`EcoPillco server running on port ${PORT}`);
});
