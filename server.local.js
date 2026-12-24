require('dotenv').config();

const path = require('path');
const express = require('express');
const apiApp = require('./api/index');

const localApp = express();
const publicDir = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 3000);

// API-Routen einbinden
localApp.use(apiApp);

// Admin-Route sauber ausliefern
localApp.get(['/admin', '/admin/'], (req, res) => {
  res.sendFile(path.join(publicDir, 'admin.html'));
});

// Statisches Frontend aus public/
localApp.use(express.static(publicDir));

// Fallback auf index.html
localApp.get('*', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

localApp.listen(PORT, () => {
  console.log(`LAST CALL läuft lokal auf http://localhost:${PORT}`);
  console.log(`Admin-Zentrale:          http://localhost:${PORT}/admin`);
  console.log(`Health-Check:            http://localhost:${PORT}/api/health`);
});
