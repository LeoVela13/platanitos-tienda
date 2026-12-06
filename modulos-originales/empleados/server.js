
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();

// =====================================
// CONFIGURACIÓN DEL SERVIDOR
// =====================================

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan las credenciales de Supabase en el archivo .env');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// =====================================
// TABLAS PERMITIDAS
// =====================================

const tablas = [
    'empleados',
    'clientes',
    'proveedores',
    'productos'
];

// =====================================
// VALIDAR TABLA
// =====================================

function validarTabla(req, res, next) {
    const tabla = req.params.tabla;

    if (!tablas.includes(tabla)) {
        return res.status(404).json({
            error: 'Módulo no encontrado'
        });
    }

    next();
}

// =====================================
// LISTAR REGISTROS
// GET /api/empleados
// GET /api/clientes
// GET /api/proveedores
// GET /api/productos
// =====================================

app.get('/api/:tabla', validarTabla, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from(req.params.tabla)
            .select('*');

        if (error) throw error;

        res.json(data);

    } catch (error) {
        console.error('Error al listar:', error.message);

        res.status(500).json({
            error: error.message
        });
    }
});

// =====================================
// OBTENER UN REGISTRO
// GET /api/clientes/1
// =====================================

app.get('/api/:tabla/:id', validarTabla, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from(req.params.tabla)
            .select('*')
            .eq('id', req.params.id)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                error: 'Registro no encontrado'
            });
        }

        res.json(data);

    } catch (error) {
        console.error('Error al consultar:', error.message);

        res.status(500).json({
            error: error.message
        });
    }
});

// =====================================
// REGISTRAR REGISTRO
// POST /api/clientes
// POST /api/proveedores
// POST /api/productos
// POST /api/empleados
// =====================================

app.post('/api/:tabla', validarTabla, async (req, res) => {
    try {
        const registro = { ...req.body };

        // El ID se genera automáticamente en Supabase.
        delete registro.id;

        const { data, error } = await supabase
            .from(req.params.tabla)
            .insert([registro])
            .select();

        if (error) throw error;

        res.status(201).json({
            mensaje: 'Registro creado correctamente',
            data: data[0]
        });

    } catch (error) {
        console.error('Error al registrar:', error.message);

        res.status(500).json({
            error: error.message
        });
    }
});

// =====================================
// ACTUALIZAR REGISTRO
// PUT /api/clientes/1
// =====================================

app.put('/api/:tabla/:id', validarTabla, async (req, res) => {
    try {
        const registro = { ...req.body };

        // No permitir cambiar el ID original.
        delete registro.id;

        const { data, error } = await supabase
            .from(req.params.tabla)
            .update(registro)
            .eq('id', req.params.id)
            .select();

        if (error) throw error;

        if (!data || data.length === 0) {
            return res.status(404).json({
                error: 'No se encontró el registro'
            });
        }

        res.json({
            mensaje: 'Registro actualizado correctamente',
            data: data[0]
        });

    } catch (error) {
        console.error('Error al actualizar:', error.message);

        res.status(500).json({
            error: error.message
        });
    }
});

// =====================================
// ELIMINAR REGISTRO
// DELETE /api/clientes/1
// =====================================

app.delete('/api/:tabla/:id', validarTabla, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from(req.params.tabla)
            .delete()
            .eq('id', req.params.id)
            .select();

        if (error) throw error;

        if (!data || data.length === 0) {
            return res.status(404).json({
                error: 'No se encontró el registro'
            });
        }

        res.json({
            mensaje: 'Registro eliminado correctamente'
        });

    } catch (error) {
        console.error('Error al eliminar:', error.message);

        res.status(500).json({
            error: error.message
        });
    }
});

// =====================================
// INICIAR SERVIDOR
// =====================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log('=================================');
    console.log(' SISTEMA PLATANITOS INICIADO');
    console.log('=================================');
    console.log(`Servidor: http://localhost:${PORT}`);
    console.log('Módulos conectados:');
    console.log('- Empleados');
    console.log('- Clientes');
    console.log('- Proveedores');
    console.log('- Productos');
    console.log('=================================');
});
