const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

// Servir archivos estáticos del build de Expo (modo static)
app.use(express.static(path.join(__dirname, 'dist')));

// Manejo de SPA routing para Expo Router
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`EcoPillco static server running on port ${PORT}`);
});
