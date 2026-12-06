import express from 'express';
import cors from 'cors';
import { supabase } from './supabaseClient.js';

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Endpoint para obtener todos los clientes
app.get('/api/clientes', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('clientes')
            .select('*');

        if (error) throw error;

        res.json(data);
    } catch (error) {
        console.error('Error al obtener clientes:', error.message);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});