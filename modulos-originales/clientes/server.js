
require('dotenv').config();

const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');
const path = require('path');

const app = express();

app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname)));

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

// LISTAR CLIENTES
app.get('/api/clientes', async (req, res) => {
    const { data, error } = await supabase
        .from('clientes')
        .select('*');

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.json(data);
});

// REGISTRAR CLIENTE
app.post('/api/clientes', async (req, res) => {
    const { data, error } = await supabase
        .from('clientes')
        .insert([req.body])
        .select();

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.status(201).json({
        mensaje: 'Cliente registrado correctamente',
        data: data[0]
    });
});

// ACTUALIZAR CLIENTE
app.put('/api/clientes/:id', async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('clientes')
        .update(req.body)
        .eq('id', id)
        .select();

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    if (data.length === 0) {
        return res.status(404).json({
            error: 'Cliente no encontrado'
        });
    }

    res.json({
        mensaje: 'Cliente actualizado correctamente',
        data: data[0]
    });
});

// ELIMINAR CLIENTE
app.delete('/api/clientes/:id', async (req, res) => {
    const { id } = req.params;

    const { error } = await supabase
        .from('clientes')
        .delete()
        .eq('id', id);

    if (error) {
        return res.status(500).json({ error: error.message });
    }

    res.json({
        mensaje: 'Cliente eliminado correctamente'
    });
});

// INICIAR SERVIDOR
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Servidor de clientes activo en http://localhost:${PORT}`);
});
