import express from 'express';
import cors from 'cors';
import 'dotenv/config';

import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { supabase } from './supabaseClient.js';

// ======================================================
// CONFIGURACIÓN GENERAL
// ======================================================

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

const PORT = Number(process.env.PORT || 5000);

const PUBLIC_DIR = path.join(__dirname, 'public');

const SESSION_SECRET =
    process.env.SESSION_SECRET ||
    crypto.randomBytes(32).toString('hex');

const SESSION_TIME = 8 * 60 * 60 * 1000;

app.disable('x-powered-by');

app.use(cors({
    origin: /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
    credentials: true,
    methods: [
        'GET',
        'POST',
        'PUT',
        'PATCH',
        'DELETE',
        'OPTIONS'
    ],
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Accept'
    ]
}));

app.use(express.json({
    limit: '1mb'
}));

app.use(express.urlencoded({
    extended: true
}));

app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
});

app.get('/', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.use(express.static(PUBLIC_DIR));


// ======================================================
// TABLAS DE SUPABASE
// ======================================================

const TABLES = new Set([
    'clientes',
    'empleados',
    'productos',
    'categorias',
    'marcas',
    'proveedores',
    'variantes',
    'compras',
    'detalle_compras',
    'ventas',
    'detalle_venta',
    'movimientos_inventario'
]);

const EDITABLE_TABLES = new Set([
    'clientes',
    'empleados',
    'productos',
    'categorias',
    'marcas',
    'proveedores',
    'variantes'
]);

const ADMIN_READ_TABLES = new Set([
    'empleados',
    'compras',
    'detalle_compras',
    'movimientos_inventario'
]);

const EMPLOYEE_FIELDS = [
    'id',
    'nombres',
    'apellidos',
    'dni',
    'email',
    'telefono',
    'cargo',
    'salario',
    'fecha_contratacion',
    'activo'
].join(',');

const TABLE_FIELDS = {

    clientes: [
        'dni',
        'nombres',
        'apellidos',
        'telefono',
        'email',
        'direccion'
    ],

    empleados: [
        'nombres',
        'apellidos',
        'dni',
        'telefono',
        'email',
        'cargo',
        'salario',
        'fecha_contratacion',
        'activo',
        'password'
    ],

    productos: [
        'categoria_id',
        'marca_id',
        'nombre',
        'descripcion',
        'modelo',
        'precio_compra',
        'precio_venta',
        'activo'
    ],

    categorias: [
        'nombre',
        'descripcion',
        'activo'
    ],

    marcas: [
        'nombre',
        'pais_origen',
        'descripcion',
        'activo'
    ],

    proveedores: [
        'razon_social',
        'ruc',
        'contacto_nombre',
        'telefono',
        'email',
        'direccion'
    ],

    variantes: [
        'producto_id',
        'talla',
        'color',
        'codigo_sku',
        'stock_actual',
        'stock_minimo',
        'activo'
    ]
};


// ======================================================
// FUNCIONES GENERALES
// ======================================================

function httpError(message, status = 400) {

    const error = new Error(message);

    error.status = status;

    return error;
}


function isUUID(value) {

    return typeof value === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
            .test(value);
}


function validateId(value) {

    if (!isUUID(value)) {
        throw httpError('Identificador inválido.');
    }

    return value;
}


function isAdmin(user) {

    return user?.activo === true &&
        ['admin', 'administrador'].includes(
            String(user?.cargo || '')
                .trim()
                .toLowerCase()
        );
}


function peruDate() {

    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Lima',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());

    const get = type =>
        parts.find(part => part.type === type).value;

    return `${get('year')}-${get('month')}-${get('day')}`;
}


function sendError(res, error, fallback = 400) {

    console.error('ERROR API:', error.message);

    if (error.code === '23503') {

        return res.status(409).json({
            error: 'El registro está relacionado con otros datos del sistema.'
        });
    }

    if (error.code === '23505') {

        return res.status(409).json({
            error: 'Ya existe un registro con esos datos.'
        });
    }

    if (error.code === '23514') {

        return res.status(400).json({
            error: 'Los datos no cumplen las restricciones de la base de datos.'
        });
    }

    if (error.code === '23502') {

        return res.status(400).json({
            error: 'Completa todos los campos obligatorios.'
        });
    }

    if (error.code === '22P02') {

        return res.status(400).json({
            error: 'Uno de los datos ingresados tiene un formato inválido.'
        });
    }

    return res.status(error.status || fallback).json({
        error: error.message || 'Ocurrió un error inesperado.'
    });
}


async function db(query) {

    const result = await query;

    if (result.error) {
        throw result.error;
    }

    return result.data;
}


async function rpc(name, parameters) {

    const result = await supabase.rpc(
        name,
        parameters
    );

    if (result.error) {
        throw result.error;
    }

    const data = Array.isArray(result.data)
        ? result.data[0]
        : result.data;

    if (data == null) {

        throw httpError(
            'La función de Supabase no devolvió información.'
        );
    }

    if (data.ok === false) {

        throw httpError(
            data.error ||
            data.mensaje ||
            'No se pudo completar la operación.'
        );
    }

    return data;
}


// ======================================================
// SESIONES
// ======================================================

function sign(value) {

    return crypto
        .createHmac('sha256', SESSION_SECRET)
        .update(value)
        .digest('hex');
}


function readSession(req) {

    const raw = req.headers.cookie
        ?.split(';')
        .map(value => value.trim())
        .find(value =>
            value.startsWith('platanitos_session=')
        )
        ?.slice('platanitos_session='.length);

    if (!raw) return null;

    const parts = raw.split('.');

    if (parts.length !== 2) return null;

    const [payload, signature] = parts;

    if (
        !payload ||
        !signature ||
        !/^[a-f0-9]{64}$/.test(signature)
    ) {
        return null;
    }

    const expected = Buffer.from(sign(payload));

    const received = Buffer.from(signature);

    if (
        expected.length !== received.length ||
        !crypto.timingSafeEqual(expected, received)
    ) {
        return null;
    }

    try {

        const data = JSON.parse(
            Buffer.from(payload, 'base64url').toString()
        );

        if (
            !data.exp ||
            data.exp <= Date.now() ||
            !isUUID(data.user?.id)
        ) {
            return null;
        }

        return data;

    } catch {

        return null;
    }
}


function cookieOptions() {

    return {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/'
    };
}


// ======================================================
// ADAPTACIÓN DE REGISTROS
// ======================================================

function cleanEmployee(employee) {

    return {
        id: employee.id,

        nombre: [
            employee.nombres,
            employee.apellidos
        ].filter(Boolean).join(' '),

        nombres: employee.nombres,
        apellidos: employee.apellidos,
        email: employee.email,
        cargo: employee.cargo,
        activo: employee.activo,
        dni: employee.dni,
        documento: employee.dni,
        telefono: employee.telefono,
        salario: employee.salario,

        fecha_contratacion:
            employee.fecha_contratacion,

        fecha_ingreso:
            employee.fecha_contratacion
    };
}


function cleanVariant(variant) {

    return {
        ...variant,

        stock: variant.stock_actual,

        sku: variant.codigo_sku,

        producto:
            variant.productos?.nombre ||
            variant.producto ||
            null,

        productos: variant.productos
            ? {
                ...variant.productos,
                codigo: variant.productos.modelo
            }
            : null
    };
}


function cleanProduct(product) {

    return {
        ...product,

        codigo: product.modelo,

        categoria:
            product.categorias?.nombre ||
            product.categoria ||
            null,

        marca:
            product.marcas?.nombre ||
            product.marca ||
            null
    };
}


function cleanSale(sale) {

    return {
        ...sale,

        numero_boleta:
            sale.numero_comprobante
    };
}


function cleanMovement(movement) {

    return {
        ...movement,

        tipo: movement.tipo_movimiento,

        referencia_id: movement.referencia,

        variantes: movement.variantes
            ? {
                ...movement.variantes,

                sku: movement.variantes.codigo_sku,

                productos: movement.variantes.productos
                    ? {
                        ...movement.variantes.productos,

                        codigo:
                            movement.variantes.productos.modelo
                    }
                    : null
            }
            : null
    };
}


function normalizeResult(table, data) {

    switch (table) {

        case 'empleados':
            return cleanEmployee(data);

        case 'variantes':
            return cleanVariant(data);

        case 'productos':
            return cleanProduct(data);

        case 'ventas':
            return cleanSale(data);

        case 'movimientos_inventario':
            return cleanMovement(data);

        default:
            return data;
    }
}


// ======================================================
// AUTENTICACIÓN Y PERMISOS
// ======================================================

async function requireAuth(req, res, next) {

    const session = readSession(req);

    if (!session?.user?.id) {

        return res.status(401).json({
            error: 'La sesión venció. Inicia sesión nuevamente.'
        });
    }

    try {

        const data = await db(
            supabase
                .from('empleados')
                .select(EMPLOYEE_FIELDS)
                .eq('id', session.user.id)
                .maybeSingle()
        );

        if (!data || data.activo !== true) {

            return res.status(401).json({
                error: 'El usuario no está activo.'
            });
        }

        req.user = cleanEmployee(data);

        next();

    } catch (error) {

        console.error(
            'ERROR DE AUTENTICACIÓN:',
            error.message
        );

        res.status(500).json({
            error: 'No se pudo comprobar la sesión.'
        });
    }
}


function requireAdmin(req, res, next) {

    if (!isAdmin(req.user)) {

        return res.status(403).json({
            error: 'Solo el administrador puede realizar esta operación.'
        });
    }

    next();
}


function requireTableAccess(req, res, next) {

    const table = req.params.tabla;

    if (!TABLES.has(table)) {

        return res.status(404).json({
            error: 'Módulo no encontrado.'
        });
    }

    if (
        ADMIN_READ_TABLES.has(table) &&
        !isAdmin(req.user)
    ) {

        return res.status(403).json({
            error: 'No tienes permisos para consultar este módulo.'
        });
    }

    next();
}


// ======================================================
// NORMALIZAR FORMULARIOS
// ======================================================

function normalizeBody(table, input) {

    const source = { ...input };

    if (table === 'empleados') {

        if (source.documento !== undefined) {

            source.dni = source.documento;
        }

        if (source.fecha_ingreso !== undefined) {

            source.fecha_contratacion =
                source.fecha_ingreso;
        }

        if (source.nombre !== undefined) {

            const parts = String(source.nombre)
                .trim()
                .split(/\s+/);

            if (source.nombres === undefined) {

                source.nombres = parts.shift() || '';
            }

            if (source.apellidos === undefined) {

                source.apellidos = parts.join(' ');
            }
        }

        if (source.email !== undefined) {

            source.email = String(source.email || '')
                .trim()
                .toLowerCase();
        }

        if (!source.password) {

            delete source.password;
        }
    }

    if (table === 'variantes') {

        if (source.stock !== undefined) {

            source.stock_actual = source.stock;
        }

        if (source.sku !== undefined) {

            source.codigo_sku = source.sku;
        }
    }

    if (table === 'productos') {

        if (source.codigo !== undefined) {

            source.modelo = source.codigo;
        }
    }

    const allowed = TABLE_FIELDS[table] || [];

    return Object.fromEntries(
        Object.entries(source)
            .filter(([key]) => allowed.includes(key))
            .map(([key, value]) => [
                key,
                typeof value === 'string' &&
                key !== 'password'
                    ? value.trim()
                    : value
            ])
    );
}


// ======================================================
// VALIDACIONES
// ======================================================

function validateBody(table, body, creating = false) {

    if (
        body.email !== undefined &&
        body.email !== null
    ) {

        const email = String(body.email).trim();

        if (
            email &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {

            throw httpError(
                'Ingresa un correo electrónico válido con @.'
            );
        }

        body.email = email
            ? email.toLowerCase()
            : null;
    }

    if (
        body.dni !== undefined &&
        body.dni !== null &&
        !/^\d{8}$/.test(String(body.dni))
    ) {

        throw httpError(
            'El DNI debe contener exactamente 8 números.'
        );
    }

    if (
        body.ruc !== undefined &&
        body.ruc !== null &&
        !/^\d{11}$/.test(String(body.ruc))
    ) {

        throw httpError(
            'El RUC debe contener exactamente 11 números.'
        );
    }

    if (table === 'empleados') {

        if (
            (creating || body.email !== undefined) &&
            !body.email
        ) {

            throw httpError(
                'El correo del empleado es obligatorio.'
            );
        }

        if (creating && !body.password) {

            throw httpError(
                'La contraseña es obligatoria.'
            );
        }

        if (body.password !== undefined) {

            const password = String(body.password);

            if (
                password.length < 6 ||
                password.length > 15
            ) {

                throw httpError(
                    'La contraseña debe tener entre 6 y 15 caracteres.'
                );
            }

            body.password = password;
        }
    }

    const numericFields = [
        'precio_compra',
        'precio_venta',
        'salario',
        'stock_actual',
        'stock_minimo'
    ];

    for (const field of numericFields) {

        if (body[field] === undefined) continue;

        if (body[field] === null) {

            if (field.startsWith('stock_')) {

                throw httpError(
                    'El stock no puede estar vacío.'
                );
            }

            continue;
        }

        if (
            body[field] === '' ||
            typeof body[field] === 'boolean'
        ) {

            throw httpError(
                `El campo ${field} es inválido.`
            );
        }

        const value = Number(body[field]);

        if (!Number.isFinite(value) || value < 0) {

            throw httpError(
                `El campo ${field} debe ser positivo o cero.`
            );
        }

        if (
            field.startsWith('stock_') &&
            (
                !Number.isSafeInteger(value) ||
                value > 2147483647
            )
        ) {

            throw httpError(
                'El stock debe ser un número entero válido.'
            );
        }

        body[field] = value;
    }

    if (
        body.activo !== undefined &&
        typeof body.activo !== 'boolean'
    ) {

        throw httpError(
            'El estado del registro es inválido.'
        );
    }

    for (const field of [
        'categoria_id',
        'marca_id',
        'producto_id'
    ]) {

        if (
            body[field] !== undefined &&
            body[field] !== null
        ) {

            validateId(body[field]);
        }
    }

    const required = {

        clientes: [
            'dni',
            'nombres',
            'apellidos'
        ],

        empleados: [
            'dni',
            'nombres',
            'apellidos',
            'email',
            'cargo'
        ],

        productos: [
            'nombre',
            'categoria_id',
            'marca_id',
            'precio_compra',
            'precio_venta'
        ],

        categorias: [
            'nombre'
        ],

        marcas: [
            'nombre'
        ],

        proveedores: [
            'razon_social',
            'ruc'
        ],

        variantes: [
            'producto_id',
            'talla',
            'color',
            'codigo_sku'
        ]
    };

    for (const field of required[table] || []) {

        if (!creating && body[field] === undefined) {
            continue;
        }

        if (
            body[field] === undefined ||
            body[field] === null ||
            body[field] === ''
        ) {

            throw httpError(
                `El campo ${field.replaceAll('_', ' ')} es obligatorio.`
            );
        }
    }

    return body;
}


// ======================================================
// ESTADO DEL SERVIDOR
// ======================================================

app.get('/api/health', (_req, res) => {

    res.json({
        ok: true,
        app: 'PLATANITOS',
        mensaje: 'Servidor funcionando correctamente',
        puerto: PORT
    });
});


// ======================================================
// COMPROBAR SUPABASE
// ======================================================

app.get(
    '/api/health/database',
    requireAuth,
    requireAdmin,
    async (_req, res) => {

        try {

            const result = await supabase
                .from('productos')
                .select('id', {
                    count: 'exact',
                    head: true
                });

            if (result.error) {
                throw result.error;
            }

            res.json({
                ok: true,
                mensaje: 'Conexión con Supabase correcta.',
                productos: result.count ?? 0
            });

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// INICIAR SESIÓN
// ======================================================

app.post('/api/auth/login', async (req, res) => {

    try {

        const email = String(
            req.body.email || ''
        ).trim().toLowerCase();

        const password = String(
            req.body.password || ''
        );

        if (!email || !password) {

            return res.status(400).json({
                error: 'Ingresa correo y contraseña.'
            });
        }

        if (!email.includes('@')) {

            return res.status(400).json({
                error: 'El correo debe contener el símbolo @.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {

            return res.status(400).json({
                error: 'Ingresa un correo electrónico válido.'
            });
        }

        const data = await db(
            supabase
                .from('empleados')
                .select(`${EMPLOYEE_FIELDS},password`)
                .eq('email', email)
                .maybeSingle()
        );

        if (!data || data.password !== password) {

            return res.status(401).json({
                error: 'Correo o contraseña incorrectos.'
            });
        }

        if (data.activo !== true) {

            return res.status(403).json({
                error: 'El usuario se encuentra inactivo.'
            });
        }

        const user = cleanEmployee(data);

        const payload = Buffer.from(
            JSON.stringify({
                user: {
                    id: user.id
                },

                exp: Date.now() + SESSION_TIME
            })
        ).toString('base64url');

        res.cookie(
            'platanitos_session',
            `${payload}.${sign(payload)}`,
            {
                ...cookieOptions(),
                maxAge: SESSION_TIME
            }
        );

        res.json({
            ok: true,
            mensaje: 'Inicio de sesión correcto.',
            user
        });

    } catch (error) {

        console.error('ERROR LOGIN:', error.message);

        res.status(500).json({
            error: 'No se pudo validar el acceso. Revisa la conexión con Supabase.'
        });
    }
});


// ======================================================
// RECUPERAR SESIÓN
// ======================================================

app.get(
    '/api/auth/me',
    requireAuth,
    (req, res) => {

        res.json({
            ok: true,
            user: req.user
        });
    }
);


// ======================================================
// CERRAR SESIÓN
// ======================================================

app.post('/api/auth/logout', (_req, res) => {

    res.clearCookie(
        'platanitos_session',
        cookieOptions()
    );

    res.json({
        ok: true,
        mensaje: 'Sesión cerrada correctamente.'
    });
});


// ======================================================
// CAMBIAR CONTRASEÑA
// ======================================================

app.post(
    '/api/auth/password',
    requireAuth,
    async (req, res) => {

        try {

            const current = String(
                req.body.currentPassword || ''
            );

            const next = String(
                req.body.newPassword || ''
            );

            if (
                !current ||
                next.length < 6 ||
                next.length > 15
            ) {

                throw httpError(
                    'La nueva contraseña debe tener entre 6 y 15 caracteres.'
                );
            }

            if (current === next) {

                throw httpError(
                    'La nueva contraseña debe ser diferente.'
                );
            }

            const data = await db(
                supabase
                    .from('empleados')
                    .select('id,password')
                    .eq('id', req.user.id)
                    .maybeSingle()
            );

            if (!data || data.password !== current) {

                throw httpError(
                    'La contraseña actual no coincide.'
                );
            }

            await db(
                supabase
                    .from('empleados')
                    .update({
                        password: next
                    })
                    .eq('id', req.user.id)
                    .eq('password', current)
                    .select('id')
                    .single()
            );

            res.json({
                ok: true,
                mensaje: 'Contraseña actualizada correctamente.'
            });

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// DASHBOARD
// ======================================================

app.get(
    '/api/dashboard',
    requireAuth,
    async (_req, res) => {

        try {

            const dateString = peruDate();

            const start = new Date(
                `${dateString}T00:00:00-05:00`
            );

            const end = new Date(
                start.getTime() + 86400000
            );

            const [
                clients,
                staff,
                products,
                sales,
                purchases,
                todaySales,
                lowStock,
                recent
            ] = await Promise.all([

                supabase
                    .from('clientes')
                    .select('id', {
                        count: 'exact',
                        head: true
                    }),

                supabase
                    .from('empleados')
                    .select('id', {
                        count: 'exact',
                        head: true
                    })
                    .eq('activo', true),

                supabase
                    .from('productos')
                    .select('id', {
                        count: 'exact',
                        head: true
                    })
                    .eq('activo', true),

                supabase
                    .from('ventas')
                    .select('id', {
                        count: 'exact',
                        head: true
                    })
                    .eq('estado', 'completada'),

                supabase
                    .from('compras')
                    .select('id', {
                        count: 'exact',
                        head: true
                    })
                    .eq('estado', 'recibida'),

                supabase
                    .from('ventas')
                    .select('total')
                    .eq('estado', 'completada')
                    .gte('fecha', start.toISOString())
                    .lt('fecha', end.toISOString()),

                supabase
                    .from('variantes')
                    .select(`
                        id,
                        talla,
                        color,
                        stock_actual,
                        stock_minimo,
                        codigo_sku,
                        producto_id,
                        productos!inner(nombre,activo)
                    `)
                    .eq('activo', true)
                    .eq('productos.activo', true),

                supabase
                    .from('ventas')
                    .select(`
                        id,
                        numero_comprobante,
                        total,
                        fecha,
                        estado
                    `)
                    .order('fecha', {
                        ascending: false
                    })
                    .limit(5)
            ]);

            const results = {
                clientes: clients,
                empleados: staff,
                productos: products,
                ventas: sales,
                compras: purchases,
                ventas_hoy: todaySales,
                variantes: lowStock,
                ventas_recientes: recent
            };

            const warnings = [];

            for (
                const [name, result]
                of Object.entries(results)
            ) {

                if (result.error) {

                    console.error(
                        `ERROR DASHBOARD ${name}:`,
                        result.error.message
                    );

                    warnings.push({
                        modulo: name,
                        error: result.error.message
                    });
                }
            }

            const low = lowStock.error
                ? null
                : (lowStock.data || [])
                    .filter(variant =>
                        Number(variant.stock_actual || 0) <=
                        Number(variant.stock_minimo || 0)
                    )
                    .map(cleanVariant);

            const dayTotal = todaySales.error
                ? null
                : (todaySales.data || []).reduce(
                    (total, sale) =>
                        total + Number(sale.total || 0),
                    0
                );

            res.json({

                clientes: clients.error
                    ? null
                    : clients.count ?? 0,

                empleados: staff.error
                    ? null
                    : staff.count ?? 0,

                productos: products.error
                    ? null
                    : products.count ?? 0,

                ventas: sales.error
                    ? null
                    : sales.count ?? 0,

                compras: purchases.error
                    ? null
                    : purchases.count ?? 0,

                ventas_hoy: dayTotal,

                ventas_recientes: recent.error
                    ? null
                    : (recent.data || []).map(cleanSale),

                stock_bajo: low,

                advertencias: warnings
            });

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// CONSULTAR PRODUCTOS
// ======================================================

app.get(
    '/api/productos',
    requireAuth,
    async (_req, res) => {

        try {

            const data = await db(
                supabase
                    .from('productos')
                    .select(`
                        *,
                        categorias(nombre),
                        marcas(nombre)
                    `)
                    .order('nombre')
                    .limit(1000)
            );

            res.json(
                (data || []).map(cleanProduct)
            );

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// CONSULTAR VARIANTES
// ======================================================

app.get(
    '/api/variantes',
    requireAuth,
    async (_req, res) => {

        try {

            const data = await db(
                supabase
                    .from('variantes')
                    .select(`
                        *,
                        productos(
                            nombre,
                            modelo,
                            precio_compra,
                            precio_venta,
                            activo
                        )
                    `)
                    .limit(1000)
            );

            res.json(
                (data || []).map(cleanVariant)
            );

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// CLIENTES PARA PUNTO DE VENTA
// ======================================================

app.get(
    '/api/ventas/clientes',
    requireAuth,
    async (_req, res) => {

        try {

            const data = await db(
                supabase
                    .from('clientes')
                    .select('*')
                    .order('nombres')
                    .limit(1000)
            );

            res.json(data || []);

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// EMPLEADOS PARA PUNTO DE VENTA
// ======================================================

app.get(
    '/api/ventas/empleados',
    requireAuth,
    async (_req, res) => {

        try {

            const data = await db(
                supabase
                    .from('empleados')
                    .select(`
                        id,
                        nombres,
                        apellidos,
                        cargo,
                        activo
                    `)
                    .eq('activo', true)
                    .order('nombres')
            );

            res.json(
                (data || []).map(cleanEmployee)
            );

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// VARIANTES DISPONIBLES PARA VENTAS
// ======================================================

app.get(
    '/api/ventas/variantes',
    requireAuth,
    async (_req, res) => {

        try {

            const data = await db(
                supabase
                    .from('variantes')
                    .select(`
                        id,
                        talla,
                        color,
                        stock_actual,
                        codigo_sku,
                        activo,
                        productos!inner(
                            id,
                            nombre,
                            modelo,
                            precio_venta,
                            activo
                        )
                    `)
                    .eq('activo', true)
                    .eq('productos.activo', true)
                    .gt('stock_actual', 0)
            );

            const variants = (data || []).map(
                variant => ({

                    id: variant.id,

                    variante_id: variant.id,

                    talla: variant.talla,

                    color: variant.color,

                    stock: variant.stock_actual,

                    stock_actual: variant.stock_actual,

                    sku: variant.codigo_sku,

                    codigo_sku: variant.codigo_sku,

                    producto_id: variant.productos.id,

                    producto: variant.productos.nombre,

                    nombre: variant.productos.nombre,

                    codigo: variant.productos.modelo,

                    precio_venta:
                        variant.productos.precio_venta,

                    producto_activo:
                        variant.productos.activo,

                    variante_activa:
                        variant.activo
                })
            );

            variants.sort((a, b) =>
                String(a.producto).localeCompare(
                    String(b.producto),
                    'es'
                )
            );

            res.json(variants);

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// REGISTRAR VENTA
// ======================================================

app.post(
    '/api/ventas',
    requireAuth,
    async (req, res) => {

        try {

            const {
                cliente_id = null,
                metodo_pago,
                descuento = 0,
                detalle
            } = req.body;

            const method = String(metodo_pago || '')
                .trim()
                .toLowerCase();

            const methods = [
                'efectivo',
                'tarjeta',
                'yape',
                'plin',
                'transferencia'
            ];

            if (!methods.includes(method)) {

                throw httpError(
                    'Método de pago inválido.'
                );
            }

            if (cliente_id) {

                validateId(cliente_id);
            }

            if (
                !Array.isArray(detalle) ||
                !detalle.length
            ) {

                throw httpError(
                    'El detalle de venta no puede estar vacío.'
                );
            }

            if (detalle.length > 500) {

                throw httpError(
                    'Demasiados productos en la venta.'
                );
            }

            const quantities = new Map();

            for (const item of detalle) {

                const id = validateId(item?.variante_id);

                const quantity = Number(item?.cantidad);

                if (
                    !Number.isSafeInteger(quantity) ||
                    quantity <= 0
                ) {

                    throw httpError(
                        'Agrega productos con cantidades válidas.'
                    );
                }

                const accumulated =
                    (quantities.get(id) || 0) + quantity;

                if (accumulated > 2147483647) {

                    throw httpError(
                        'Cantidad demasiado grande.'
                    );
                }

                quantities.set(id, accumulated);
            }

            const discount = Number(descuento);

            if (
                !Number.isFinite(discount) ||
                discount < 0
            ) {

                throw httpError(
                    'El descuento debe ser válido y no negativo.'
                );
            }

            const finalDetail = Array.from(
                quantities,
                ([variante_id, cantidad]) => ({
                    variante_id,
                    cantidad
                })
            ).sort((a, b) =>
                a.variante_id.localeCompare(b.variante_id)
            );

            const result = await rpc(
                'registrar_venta',
                {
                    p_cliente_id: cliente_id || null,

                    p_empleado_id: req.user.id,

                    p_metodo_pago: method,

                    p_descuento:
                        Math.round(discount * 100) / 100,

                    p_detalle: finalDetail
                }
            );

            const comprobante =
                result.numero_comprobante ||
                result.numero_boleta;

            res.status(201).json({

                ok: true,

                mensaje: 'Venta registrada con éxito.',

                venta: {

                    id: result.venta_id,

                    numero_comprobante: comprobante,

                    numero_boleta: comprobante,

                    subtotal: result.subtotal,

                    descuento: result.descuento,

                    igv: result.igv,

                    total: result.total
                },

                detalle: result.lineas
            });

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// HISTORIAL DE VENTAS
// ======================================================

app.get(
    '/api/ventas/historial',
    requireAuth,
    async (req, res) => {

        try {

            const limit = Math.min(
                Math.max(
                    Math.trunc(
                        Number(req.query.limit) || 100
                    ),
                    1
                ),
                1000
            );

            const data = await db(
                supabase
                    .from('ventas')
                    .select(`
                        *,
                        clientes(nombres,apellidos,dni),
                        empleados(nombres,apellidos)
                    `)
                    .order('fecha', {
                        ascending: false
                    })
                    .limit(limit)
            );

            res.json(
                (data || []).map(cleanSale)
            );

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// DETALLE DE UNA VENTA
// ======================================================

app.get(
    '/api/ventas/:id/detalle',
    requireAuth,
    async (req, res) => {

        try {

            const id = validateId(req.params.id);

            const data = await db(
                supabase
                    .from('detalle_venta')
                    .select(`
                        *,
                        variantes(
                            talla,
                            color,
                            codigo_sku,
                            productos(nombre,modelo)
                        )
                    `)
                    .eq('venta_id', id)
            );

            res.json(data || []);

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// ANULAR VENTA
// ======================================================

app.post(
    '/api/ventas/:id/anular',
    requireAuth,
    requireAdmin,
    async (req, res) => {

        try {

            const id = validateId(req.params.id);

            const data = await rpc(
                'anular_venta',
                {
                    p_venta_id: id,

                    p_empleado_id: req.user.id
                }
            );

            res.json({
                ok: true,

                mensaje:
                    'Venta anulada. Stock devuelto al inventario.',

                data
            });

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// HISTORIAL DE CLIENTES
// ======================================================

app.get(
    '/api/clientes/:id/historial',
    requireAuth,
    async (req, res) => {

        try {

            const id = validateId(req.params.id);

            const data = await db(
                supabase
                    .from('ventas')
                    .select(`
                        id,
                        numero_comprobante,
                        fecha,
                        total,
                        metodo_pago,
                        estado
                    `)
                    .eq('cliente_id', id)
                    .order('fecha', {
                        ascending: false
                    })
                    .limit(200)
            );

            res.json(
                (data || []).map(cleanSale)
            );

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// REGISTRAR COMPRA
// ======================================================

async function registerPurchase(req, res) {

    try {

        const {
            proveedor_id,
            numero_factura,
            observaciones,
            detalle
        } = req.body;

        validateId(proveedor_id);

        const invoice = String(
            numero_factura || ''
        ).trim();

        if (!invoice || invoice.length > 50) {

            throw httpError(
                'Ingresa un número de factura válido.'
            );
        }

        if (
            !Array.isArray(detalle) ||
            !detalle.length
        ) {

            throw httpError(
                'Agrega al menos un producto a la compra.'
            );
        }

        if (detalle.length > 500) {

            throw httpError(
                'Demasiados productos en la compra.'
            );
        }

        const finalDetail = detalle.map(item => {

            const id = validateId(item?.variante_id);

            const quantity = Number(item?.cantidad);

            const price = Number(item?.precio_unitario);

            if (
                !Number.isSafeInteger(quantity) ||
                quantity <= 0 ||
                quantity > 2147483647
            ) {

                throw httpError(
                    'La cantidad debe ser un número entero positivo.'
                );
            }

            if (
                item.precio_unitario === null ||
                item.precio_unitario === '' ||
                !Number.isFinite(price) ||
                price < 0
            ) {

                throw httpError(
                    'El precio unitario es inválido.'
                );
            }

            return {

                variante_id: id,

                cantidad: quantity,

                precio_unitario:
                    Math.round(price * 100) / 100
            };
        });

        finalDetail.sort((a, b) =>
            a.variante_id.localeCompare(b.variante_id)
        );

        const data = await rpc(
            'registrar_compra',
            {
                p_proveedor_id: proveedor_id,

                p_empleado_id: req.user.id,

                p_numero_factura: invoice,

                p_observaciones:
                    String(observaciones || '').trim() || null,

                p_detalle: finalDetail
            }
        );

        res.status(201).json({

            ok: true,

            mensaje:
                'Compra registrada. Inventario actualizado.',

            data
        });

    } catch (error) {

        sendError(res, error);
    }
}


app.post(
    '/api/compras/registrar',
    requireAuth,
    requireAdmin,
    registerPurchase
);


app.post(
    '/api/compras',
    requireAuth,
    requireAdmin,
    registerPurchase
);


// ======================================================
// HISTORIAL DE COMPRAS
// ======================================================

async function purchaseHistory(_req, res) {

    try {

        const data = await db(
            supabase
                .from('compras')
                .select(`
                    *,
                    proveedores(
                        razon_social,
                        ruc
                    ),
                    empleados(
                        nombres,
                        apellidos
                    ),
                    detalle_compras(
                        *,
                        variantes(
                            talla,
                            color,
                            codigo_sku,
                            productos(nombre)
                        )
                    )
                `)
                .order('fecha', {
                    ascending: false
                })
                .limit(1000)
        );

        res.json(data || []);

    } catch (error) {

        sendError(res, error, 500);
    }
}


app.get(
    '/api/historial/compras',
    requireAuth,
    requireAdmin,
    purchaseHistory
);


app.get(
    '/api/compras/historial',
    requireAuth,
    requireAdmin,
    purchaseHistory
);


// ======================================================
// DETALLE DE COMPRA
// ======================================================

app.get(
    '/api/compras/:id/detalle',
    requireAuth,
    requireAdmin,
    async (req, res) => {

        try {

            const id = validateId(req.params.id);

            const data = await db(
                supabase
                    .from('detalle_compras')
                    .select(`
                        *,
                        variantes(
                            talla,
                            color,
                            codigo_sku,
                            productos(nombre,modelo)
                        )
                    `)
                    .eq('compra_id', id)
            );

            res.json(data || []);

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// ANULAR COMPRA
// ======================================================

app.post(
    '/api/compras/:id/anular',
    requireAuth,
    requireAdmin,
    async (req, res) => {

        try {

            const id = validateId(req.params.id);

            const data = await rpc(
                'anular_compra',
                {
                    p_compra_id: id,

                    p_empleado_id: req.user.id
                }
            );

            res.json({

                ok: true,

                mensaje:
                    'Compra anulada. Inventario actualizado.',

                data
            });

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// MOVIMIENTOS DE INVENTARIO
// ======================================================

async function inventoryMovements(req, res) {

    try {

        let query = supabase
            .from('movimientos_inventario')
            .select(`
                *,
                empleados(
                    nombres,
                    apellidos
                ),
                variantes(
                    talla,
                    color,
                    codigo_sku,
                    productos(
                        nombre,
                        modelo
                    )
                )
            `)
            .order('fecha', {
                ascending: false
            })
            .limit(1000);

        const type = String(
            req.query.tipo || ''
        ).toLowerCase();

        if (
            ['entrada', 'salida', 'ajuste'].includes(type)
        ) {

            query = query.eq(
                'tipo_movimiento',
                type
            );
        }

        if (req.query.variante_id) {

            query = query.eq(
                'variante_id',
                validateId(req.query.variante_id)
            );
        }

        const data = await db(query);

        res.json(
            (data || []).map(cleanMovement)
        );

    } catch (error) {

        sendError(res, error, 500);
    }
}


app.get(
    '/api/inventario/movimientos',
    requireAuth,
    requireAdmin,
    inventoryMovements
);


app.get(
    '/api/historial/movimientos',
    requireAuth,
    requireAdmin,
    inventoryMovements
);


// ======================================================
// AJUSTAR STOCK MANUALMENTE
// ======================================================

app.post(
    '/api/variantes/:id/ajustar-stock',
    requireAuth,
    requireAdmin,
    async (req, res) => {

        try {

            const id = validateId(req.params.id);

            const { stock_actual, motivo } = req.body;

            if (
                !Number.isSafeInteger(stock_actual) ||
                stock_actual < 0 ||
                stock_actual > 2147483647
            ) {

                throw httpError(
                    'El stock debe ser un número entero positivo o cero.'
                );
            }

            if (
                typeof motivo !== 'string' ||
                !motivo.trim()
            ) {

                throw httpError(
                    'Ingresa el motivo del ajuste.'
                );
            }

            const data = await rpc(
                'ajustar_stock',
                {
                    p_variante_id: id,

                    p_empleado_id: req.user.id,

                    p_stock_nuevo: stock_actual,

                    p_motivo: motivo.trim()
                }
            );

            res.json({

                ok: true,

                mensaje:
                    'Stock actualizado y movimiento registrado.',

                data
            });

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// CONSULTAR REGISTROS GENERALES
// ======================================================

app.get(
    '/api/:tabla',
    requireAuth,
    requireTableAccess,
    async (req, res) => {

        const table = req.params.tabla;

        try {

            const fields = table === 'empleados'
                ? EMPLOYEE_FIELDS
                : '*';

            let query = supabase
                .from(table)
                .select(fields)
                .limit(1000);

            if ([
                'categorias',
                'marcas',
                'productos'
            ].includes(table)) {

                query = query.order('nombre');
            }

            if ([
                'clientes',
                'empleados'
            ].includes(table)) {

                query = query.order('nombres');
            }

            if (table === 'proveedores') {

                query = query.order('razon_social');
            }

            if ([
                'compras',
                'ventas',
                'movimientos_inventario'
            ].includes(table)) {

                query = query.order('fecha', {
                    ascending: false
                });
            }

            const data = await db(query);

            res.json(
                (data || []).map(row =>
                    normalizeResult(table, row)
                )
            );

        } catch (error) {

            sendError(res, error, 500);
        }
    }
);


// ======================================================
// CONSULTAR REGISTRO POR ID
// ======================================================

app.get(
    '/api/:tabla/:id',
    requireAuth,
    requireTableAccess,
    async (req, res) => {

        try {

            const table = req.params.tabla;

            const id = validateId(req.params.id);

            const fields = table === 'empleados'
                ? EMPLOYEE_FIELDS
                : '*';

            const data = await db(
                supabase
                    .from(table)
                    .select(fields)
                    .eq('id', id)
                    .maybeSingle()
            );

            if (!data) {

                throw httpError(
                    'Registro no encontrado.',
                    404
                );
            }

            res.json(
                normalizeResult(table, data)
            );

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// REGISTRAR NUEVOS DATOS
// ======================================================

app.post(
    '/api/:tabla',
    requireAuth,
    requireAdmin,
    async (req, res) => {

        const table = req.params.tabla;

        if (!EDITABLE_TABLES.has(table)) {

            return res.status(403).json({
                error: 'No se permite registrar datos directamente en esta tabla.'
            });
        }

        try {

            const body = normalizeBody(
                table,
                req.body
            );

            if (!Object.keys(body).length) {

                throw httpError(
                    'No se recibieron datos válidos.'
                );
            }

            if ([
                'empleados',
                'productos',
                'categorias',
                'marcas',
                'variantes'
            ].includes(table)) {

                if (body.activo === undefined) {

                    body.activo = true;
                }
            }

            if (table === 'empleados') {

                if (!body.fecha_contratacion) {

                    body.fecha_contratacion = peruDate();
                }
            }

            if (table === 'variantes') {

                if (body.stock_actual === undefined) {

                    body.stock_actual = 0;
                }

                if (body.stock_minimo === undefined) {

                    body.stock_minimo = 0;
                }
            }

            validateBody(table, body, true);

            const fields = table === 'empleados'
                ? EMPLOYEE_FIELDS
                : '*';

            // El trigger de Supabase registra el stock
            // inicial de las nuevas variantes.

            const data = await db(
                supabase
                    .from(table)
                    .insert(body)
                    .select(fields)
                    .single()
            );

            res.status(201).json({

                ok: true,

                mensaje:
                    'Registro guardado correctamente en Supabase.',

                data: normalizeResult(table, data)
            });

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// ACTUALIZAR REGISTROS
// ======================================================

async function updateRecord(req, res) {

    const table = req.params.tabla;

    if (!EDITABLE_TABLES.has(table)) {

        return res.status(403).json({
            error: 'No se permite modificar registros de esta tabla.'
        });
    }

    try {

        const id = validateId(req.params.id);

        const body = normalizeBody(
            table,
            req.body
        );

        validateBody(table, body, false);

        if (!Object.keys(body).length) {

            throw httpError(
                'No hay datos para actualizar.'
            );
        }

        // Evitar que un administrador desactive
        // o quite los permisos de su propia cuenta.

        if (
            table === 'empleados' &&
            String(id) === String(req.user.id)
        ) {

            if (body.activo === false) {

                throw httpError(
                    'No puedes desactivar tu propia cuenta.'
                );
            }

            if (
                body.cargo !== undefined &&
                !['admin', 'administrador'].includes(
                    String(body.cargo)
                        .trim()
                        .toLowerCase()
                )
            ) {

                throw httpError(
                    'No puedes quitarte tu propio cargo de administrador.'
                );
            }
        }

        // ==================================================
        // PROTEGER STOCK DE LAS VARIANTES
        // ==================================================

        if (
            table === 'variantes' &&
            body.stock_actual !== undefined
        ) {

            const current = await db(
                supabase
                    .from('variantes')
                    .select('*')
                    .eq('id', id)
                    .maybeSingle()
            );

            if (!current) {

                throw httpError(
                    'Variante no encontrada.',
                    404
                );
            }

            const newStock = Number(body.stock_actual);

            const oldStock = Number(current.stock_actual);

            // Si el formulario envía el stock sin cambios,
            // se permite editar los demás campos.

            if (newStock === oldStock) {

                delete body.stock_actual;

            } else {

                // El stock debe modificarse mediante
                // ajustar_stock para conservar el historial.

                return res.status(409).json({

                    error:
                        'Utiliza la función Ajustar stock para modificar las existencias.',

                    codigo: 'AJUSTE_STOCK_REQUERIDO',

                    stock_actual: oldStock,

                    stock_solicitado: newStock
                });
            }

            if (!Object.keys(body).length) {

                return res.json({

                    ok: true,

                    mensaje: 'No hay cambios pendientes.',

                    data: cleanVariant(current)
                });
            }
        }

        const fields = table === 'empleados'
            ? EMPLOYEE_FIELDS
            : '*';

        const data = await db(
            supabase
                .from(table)
                .update(body)
                .eq('id', id)
                .select(fields)
                .maybeSingle()
        );

        if (!data) {

            throw httpError(
                'Registro no encontrado.',
                404
            );
        }

        res.json({

            ok: true,

            mensaje:
                'Registro actualizado correctamente en Supabase.',

            data: normalizeResult(table, data)
        });

    } catch (error) {

        sendError(res, error);
    }
}


app.put(
    '/api/:tabla/:id',
    requireAuth,
    requireAdmin,
    updateRecord
);


app.patch(
    '/api/:tabla/:id',
    requireAuth,
    requireAdmin,
    updateRecord
);


// ======================================================
// ELIMINAR REGISTROS
// ======================================================

app.delete(
    '/api/:tabla/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {

        const table = req.params.tabla;

        if (!EDITABLE_TABLES.has(table)) {

            return res.status(403).json({
                error: 'No se permite eliminar registros de esta tabla.'
            });
        }

        try {

            const id = validateId(req.params.id);

            if (
                table === 'empleados' &&
                String(id) === String(req.user.id)
            ) {

                throw httpError(
                    'No puedes eliminar tu propia cuenta.'
                );
            }

            // No eliminar productos que tengan variantes.

            if (table === 'productos') {

                const result = await supabase
                    .from('variantes')
                    .select('id', {
                        count: 'exact',
                        head: true
                    })
                    .eq('producto_id', id);

                if (result.error) {

                    throw result.error;
                }

                if (result.count > 0) {

                    throw httpError(
                        'No puedes eliminar un producto que tiene variantes. Puedes desactivarlo.',
                        409
                    );
                }
            }

            // No eliminar variantes con existencias
            // o con operaciones relacionadas.

            if (table === 'variantes') {

                const variant = await db(
                    supabase
                        .from('variantes')
                        .select('id,stock_actual')
                        .eq('id', id)
                        .maybeSingle()
                );

                if (!variant) {

                    throw httpError(
                        'Variante no encontrada.',
                        404
                    );
                }

                if (Number(variant.stock_actual) > 0) {

                    throw httpError(
                        'No puedes eliminar una variante que tiene stock disponible.',
                        409
                    );
                }

                const checks = await Promise.all([

                    supabase
                        .from('detalle_venta')
                        .select('id', {
                            count: 'exact',
                            head: true
                        })
                        .eq('variante_id', id),

                    supabase
                        .from('detalle_compras')
                        .select('id', {
                            count: 'exact',
                            head: true
                        })
                        .eq('variante_id', id),

                    supabase
                        .from('movimientos_inventario')
                        .select('id', {
                            count: 'exact',
                            head: true
                        })
                        .eq('variante_id', id)
                ]);

                for (const result of checks) {

                    if (result.error) {

                        throw result.error;
                    }

                    if (result.count > 0) {

                        throw httpError(
                            'Esta variante tiene historial de operaciones. Debes desactivarla en lugar de eliminarla.',
                            409
                        );
                    }
                }
            }

            const data = await db(
                supabase
                    .from(table)
                    .delete()
                    .eq('id', id)
                    .select('id')
                    .maybeSingle()
            );

            if (!data) {

                throw httpError(
                    'Registro no encontrado.',
                    404
                );
            }

            res.json({

                ok: true,

                mensaje:
                    'Registro eliminado correctamente de Supabase.'
            });

        } catch (error) {

            sendError(res, error);
        }
    }
);


// ======================================================
// RUTAS API NO ENCONTRADAS
// ======================================================

app.use('/api', (_req, res) => {

    res.status(404).json({

        error: 'Ruta de API no encontrada.'
    });
});


// ======================================================
// REDIRECCIÓN DE LA INTERFAZ
// ======================================================

app.get(/.*/, (req, res) => {

    if (path.extname(req.path)) {

        return res.status(404).send(
            'Archivo no encontrado.'
        );
    }

    res.sendFile(
        path.join(PUBLIC_DIR, 'index.html')
    );
});


// ======================================================
// MANEJO GENERAL DE ERRORES
// ======================================================

app.use((error, req, res, next) => {

    console.error(
        'ERROR DEL SERVIDOR:',
        error.message
    );

    if (res.headersSent) {

        return next(error);
    }

    res.status(error.status || 500).json({

        error: 'Ocurrió un error en el servidor.'
    });
});


// ======================================================
// INICIAR SERVIDOR
// ======================================================

const server = app.listen(PORT, () => {

    console.log('');

    console.log(
        '========================================'
    );

    console.log(
        '    SISTEMA DE GESTIÓN PLATANITOS'
    );

    console.log(
        '========================================'
    );

    console.log(
        `Servidor: http://localhost:${PORT}`
    );

    console.log(
        `Servidor: http://127.0.0.1:${PORT}`
    );

    console.log(
        `API: http://localhost:${PORT}/api/health`
    );

    console.log(
        'Live Server: http://localhost:5500'
    );

    console.log(
        'CORS: Habilitado'
    );

    console.log(
        'Módulo de clientes: Habilitado'
    );

    console.log(
        'Módulo de empleados: Habilitado'
    );

    console.log(
        'Módulo de productos: Habilitado'
    );

    console.log(
        'Módulo de ventas: Habilitado'
    );

    console.log(
        'Módulo de compras: Habilitado'
    );

    console.log(
        'Módulo de inventario: Habilitado'
    );

    console.log(
        'Rutas de auditoría de stock: Habilitadas'
    );

    console.log(
        'Servidor iniciado correctamente.'
    );

    console.log(
        '========================================'
    );

    console.log('');
});


server.on('error', error => {

    if (error.code === 'EADDRINUSE') {

        console.error(
            `El puerto ${PORT} ya está siendo utilizado.`
        );

        console.error(
            'Cierra el servidor anterior antes de iniciar otro.'
        );

    } else {

        console.error(
            'No se pudo iniciar el servidor:',
            error.message
        );
    }

    process.exitCode = 1;
});


// ======================================================
// CIERRE SEGURO DEL SERVIDOR
// ======================================================

function shutdown() {

    console.log(
        '\nCerrando servidor PLATANITOS...'
    );

    server.close(() => {

        console.log(
            'Servidor cerrado correctamente.'
        );

        process.exit(0);
    });

    setTimeout(() => {

        process.exit(1);

    }, 10000).unref();
}


process.on('SIGINT', shutdown);

process.on('SIGTERM', shutdown);


// ======================================================
// FIN DEL SERVIDOR PLATANITOS
// ======================================================