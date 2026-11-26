const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

// Leaflet se sirve local en web; se cachea un año para que el mapa del panel
// arranque de inmediato en visitas posteriores.
app.use('/leaflet', express.static(path.join(__dirname, 'dist', 'leaflet'), {
  maxAge: '365d',
  immutable: true,
}));

// Servir archivos estáticos del build de Expo (modo static).
// Con extensions: ['html'] una URL como /admin-dashboard entrega
// admin-dashboard.html en vez de index.html, para que la hidratación
// reciba la ruta correcta desde el primer render.
app.use(express.static(path.join(__dirname, 'dist'), { extensions: ['html'] }));

// Manejo de SPA routing para Expo Router
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`EcoPillco static server running on port ${PORT}`);
});
