const express = require('express');
const supabase = require('../supabaseClient');
const router = express.Router();

/** GET /api/ventas/clientes */
router.get('/clientes', async (_req, res) => {
  const { data, error } = await supabase
    .from('clientes')
    .select('id, nombres, apellidos, numero_documento')
    .order('nombres');

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

/** GET /api/ventas/variantes */
router.get('/variantes', async (_req, res) => {
  const { data, error } = await supabase
    .from('variantes')
    .select(`
      id,
      talla,
      stock,
      sku,
      productos!inner (
        id,
        nombre,
        codigo,
        precio_venta
      )
    `)
    .eq('activo', true)
    .eq('productos.activo', true)
    .gt('stock', 0)
    .order('productos(nombre)', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });

  // Aplanar la respuesta anidada para el frontend
  const variantes = data.map(v => ({
    variante_id: v.id,
    talla: v.talla,
    stock: v.stock,
    sku: v.sku,
    producto_id: v.productos.id,
    producto: v.productos.nombre,
    codigo: v.productos.codigo,
    precio_venta: v.productos.precio_venta,
  }));

  res.json(variantes);
});
/**
 * POST /api/ventas
 * Body:
 * {
 *   "cliente_id": "uuid" | null,
 *   "empleado_id": null,
 *   "metodo_pago": "Efectivo",
 *   "descuento": 0,
 *   "detalle": [ { "variante_id": "uuid", "cantidad": 2 } ]
 * }
 */
router.post('/', async (req, res) => {
  const {
    cliente_id = null,
    empleado_id = null,
    metodo_pago,
    descuento = 0,
    detalle,
  } = req.body;

  // Validaciones básicas en el servidor
  if (!Array.isArray(detalle) || detalle.length === 0) {
    return res.status(400).json({ error: 'El detalle no puede estar vacío' });
  }

  const metodosValidos = ['Efectivo', 'Tarjeta', 'Yape', 'Plin', 'Transferencia'];
  if (!metodosValidos.includes(metodo_pago)) {
    return res.status(400).json({ error: 'Método de pago inválido' });
  }

  for (const item of detalle) {
    if (!item.variante_id || !Number.isInteger(item.cantidad) || item.cantidad <= 0) {
      return res.status(400).json({
        error: 'Cada línea requiere variante_id y cantidad > 0',
      });
    }
  }

  // Llamada a la función de base de datos vía RPC
  const { data, error } = await supabase.rpc('registrar_venta', {
    p_cliente_id: cliente_id,
    p_empleado_id: empleado_id,
    p_metodo_pago: metodo_pago,
    p_descuento: Number(descuento) || 0,
    p_detalle: detalle,  // supabase-js serializa automáticamente a JSONB
  });

  if (error) {
    console.error('Error al registrar venta:', error.message);
    return res.status(400).json({ error: error.message });
  }

  res.status(201).json({
    mensaje: 'Venta registrada con éxito',
    venta: {
      id: data.venta_id,
      numero_boleta: data.numero_boleta,
      subtotal: data.subtotal,
      descuento: data.descuento,
      igv: data.igv,
      total: data.total,
    },
    detalle: data.lineas,
  });
});
