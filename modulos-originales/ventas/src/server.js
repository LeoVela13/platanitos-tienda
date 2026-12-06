
const express = require('express');
const path = require('path');
require('dotenv').config();

const ventasRouter = require('./routes/ventas');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/ventas', ventasRouter);
app.get('/api/health', (_req, res) => res.json({ ok: true }));
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Servidor en http://localhost:${PORT}`));
