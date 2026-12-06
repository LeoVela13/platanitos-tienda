const API_URL = `http://${window.location.hostname}:5000`;

const $ = selector => document.querySelector(selector);

let currentUser = null;
let currentPage = 'dashboard';
let records = [];
let cart = [];
let posClients = [];
let posVariants = [];
let purchaseVariants = [];
let purchaseRows = [];
let busy = false;
let pageVersion = 0;
let toastTimer;

const labels = {
    dashboard: 'Dashboard',
    inventario: 'Inventario / Productos',
    clientes: 'Clientes',
    empleados: 'Usuarios y seguridad',
    productos: 'Productos',
    categorias: 'Categorías',
    marcas: 'Marcas',
    proveedores: 'Proveedores',
    variantes: 'Variantes',
    compras: 'Compras',
    ventas: 'Punto de venta',
    historialVentas: 'Historial de ventas',
    movimientos: 'Movimientos de inventario'
};

// =============================================
// CONFIGURACIÓN DE FORMULARIOS
// =============================================

const fields = {
    clientes: [
        ['dni', 'DNI', 'text', true],
        ['nombres', 'Nombres', 'text', true],
        ['apellidos', 'Apellidos', 'text', true],
        ['telefono', 'Teléfono', 'text'],
        ['email', 'Correo electrónico', 'email'],
        ['direccion', 'Dirección', 'text']
    ],

    empleados: [
        ['nombres', 'Nombres', 'text', true],
        ['apellidos', 'Apellidos', 'text', true],
        ['dni', 'DNI', 'text', true],
        ['cargo', 'Cargo', 'text', true],
        ['telefono', 'Teléfono', 'text'],
        ['email', 'Correo electrónico', 'email', true],
        ['salario', 'Salario', 'number'],
        ['fecha_contratacion', 'Fecha de contratación', 'date'],
        ['activo', 'Estado', 'boolean'],
        ['password', 'Contraseña', 'password']
    ],

    productos: [
        ['modelo', 'Modelo', 'text'],
        ['nombre', 'Nombre del producto', 'text', true],
        ['descripcion', 'Descripción', 'textarea'],
        ['categoria_id', 'Categoría', 'relation', true, 'categorias'],
        ['marca_id', 'Marca', 'relation', true, 'marcas'],
        ['precio_compra', 'Precio de compra', 'number', true],
        ['precio_venta', 'Precio de venta', 'number', true],
        ['activo', 'Estado', 'boolean']
    ],

    categorias: [
        ['nombre', 'Nombre', 'text', true],
        ['descripcion', 'Descripción', 'textarea'],
        ['activo', 'Estado', 'boolean']
    ],

    marcas: [
        ['nombre', 'Nombre', 'text', true],
        ['pais_origen', 'País de origen', 'text'],
        ['descripcion', 'Descripción', 'textarea'],
        ['activo', 'Estado', 'boolean']
    ],

    proveedores: [
        ['razon_social', 'Razón social', 'text', true],
        ['ruc', 'RUC', 'text', true],
        ['contacto_nombre', 'Contacto', 'text'],
        ['telefono', 'Teléfono', 'text'],
        ['email', 'Correo electrónico', 'email'],
        ['direccion', 'Dirección', 'text']
    ],

    variantes: [
        ['producto_id', 'Producto', 'relation', true, 'productos'],
        ['talla', 'Talla', 'text', true],
        ['color', 'Color', 'text', true],
        ['codigo_sku', 'Código SKU', 'text', true],
        ['stock_actual', 'Stock actual', 'number', true],
        ['stock_minimo', 'Stock mínimo', 'number', true],
        ['activo', 'Estado', 'boolean']
    ]
};

const tableColumns = {
    clientes: [
        'dni', 'nombres', 'apellidos',
        'telefono', 'email', 'direccion'
    ],

    empleados: [
        'dni', 'nombres', 'apellidos',
        'cargo', 'email', 'telefono',
        'salario', 'activo'
    ],

    productos: [
        'modelo', 'nombre', 'categoria', 'marca',
        'precio_compra', 'precio_venta', 'activo'
    ],

    categorias: [
        'nombre', 'descripcion', 'activo'
    ],

    marcas: [
        'nombre', 'pais_origen', 'activo'
    ],

    proveedores: [
        'ruc', 'razon_social', 'contacto_nombre',
        'telefono', 'email'
    ],

    variantes: [
        'producto', 'talla', 'color', 'codigo_sku',
        'stock_actual', 'stock_minimo', 'activo'
    ],

    compras: [
        'numero_factura', 'proveedor',
        'fecha', 'total', 'estado'
    ],

    ventas: [
        'numero_comprobante', 'cliente',
        'fecha', 'metodo_pago', 'total', 'estado'
    ],

    movimientos: [
        'producto', 'talla', 'color',
        'tipo_movimiento', 'cantidad',
        'motivo', 'empleado', 'referencia', 'fecha'
    ]
};

// =============================================
// CONEXIÓN CON NODE.JS Y SUPABASE
// =============================================

async function api(url, options = {}) {
    let response;

    try {
        response = await fetch(API_URL + url, {
            ...options,
            credentials: 'include',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                ...(options.headers || {})
            }
        });

    } catch (error) {
        console.error(error);

        throw new Error(
            'No se pudo conectar con Node.js. ' +
            'Ejecuta npm.cmd run dev.'
        );
    }

    const raw = await response.text();

    let data;

    try {
        data = raw ? JSON.parse(raw) : {};
    } catch {
        throw new Error(
            'El servidor no devolvió una respuesta válida.'
        );
    }

    if (
        response.status === 401 &&
        url !== '/api/auth/login'
    ) {
        showLogin();

        throw new Error(
            'Tu sesión venció. Inicia sesión nuevamente.'
        );
    }

    if (!response.ok || data?.ok === false) {
        throw new Error(
            data.error ||
            data.mensaje ||
            data.message ||
            'Error HTTP ' + response.status
        );
    }

    return data;
}

async function getRecords(table) {
    return asArray(
        await api('/api/' + table)
    );
}

function post(url, body = {}) {
    return api(url, {
        method: 'POST',
        body: JSON.stringify(body)
    });
}

function put(url, body) {
    return api(url, {
        method: 'PUT',
        body: JSON.stringify(body)
    });
}

// =============================================
// FUNCIONES GENERALES
// =============================================

function esc(value) {
    return String(value ?? '').replace(
        /[&<>"']/g,
        character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]
    );
}

function sameId(a, b) {
    return String(a) === String(b);
}

function money(value) {
    return 'S/ ' + Number(value || 0).toLocaleString(
        'es-PE',
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    );
}

function roundMoney(value) {
    return Math.round(
        (Number(value) + Number.EPSILON) * 100
    ) / 100;
}

function date(value) {
    if (!value) return '—';

    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return value.split('-').reverse().join('/');
    }

    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime())
        ? '—'
        : parsed.toLocaleDateString('es-PE', {
            timeZone: 'America/Lima'
        });
}

function today() {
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

function asArray(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.rows)) return data.rows;

    throw new Error(
        'El servidor devolvió un listado inválido.'
    );
}

function userFullName(user) {
    return user?.nombre ||
        [user?.nombres, user?.apellidos]
            .filter(Boolean).join(' ') ||
        user?.email ||
        'Usuario';
}

function isAdmin() {
    return ['admin', 'administrador'].includes(
        String(currentUser?.cargo || '')
            .trim()
            .toLowerCase()
    );
}

function validPage(page, version) {
    return currentUser &&
        currentPage === page &&
        pageVersion === version;
}

function toast(message) {
    clearTimeout(toastTimer);

    $('#toastRoot').innerHTML = `
        <div class="toast">
            ${esc(message)}
        </div>
    `;

    toastTimer = setTimeout(() => {
        $('#toastRoot').innerHTML = '';
    }, 4000);
}

function closeModal(force = false) {
    if (busy && !force) return;

    $('#modalRoot').innerHTML = '';
}

function showLoading() {
    $('#content').innerHTML = `
        <div class="empty">
            Cargando información de Supabase...
        </div>
    `;
}

function showPageError(message) {
    $('#content').innerHTML = `
        <div class="notice">
            ${esc(message)}
        </div>

        <button class="btn"
            onclick="navigate(currentPage)">
            Reintentar
        </button>
    `;
}

function button(label, action, style = '') {
    return `
        <button type="button"
            class="btn ${style}"
            onclick="${action}">
            ${esc(label)}
        </button>
    `;
}

function actionButton(label, action, table, id, style = '') {
    return `
        <button type="button"
            class="btn ${style}"
            data-action="${esc(action)}"
            data-table="${esc(table)}"
            data-id="${esc(id)}">
            ${esc(label)}
        </button>
    `;
}

function pageHead(title, description, actions = '') {
    return `
        <div class="page-head">
            <div>
                <h1>${esc(title)}</h1>
                <p>${esc(description)}</p>
            </div>

            <div>${actions}</div>
        </div>
    `;
}

function modal(title, content) {
    $('#modalRoot').innerHTML = `
        <div class="modal-back">
            <div class="modal">
                <h2>${esc(title)}</h2>
                ${content}
            </div>
        </div>
    `;
}

function modalForm(title, id, content, submitLabel = 'Guardar') {
    $('#modalRoot').innerHTML = `
        <div class="modal-back">
            <form class="modal" id="${id}">
                <h2>${esc(title)}</h2>

                ${content}

                <div id="formError"
                    class="error"
                    role="alert">
                </div>

                <div class="modal-actions">
                    ${button('Cancelar', 'closeModal()')}

                    <button type="submit"
                        class="btn gold">
                        ${esc(submitLabel)}
                    </button>
                </div>
            </form>
        </div>
    `;
}

function field(label, control) {
    return `
        <div class="field">
            <label>${esc(label)}</label>
            ${control}
        </div>
    `;
}

async function executeForm(form, operation, message, refresh = true) {
    if (busy) return;

    busy = true;

    const submit = form.querySelector(
        'button[type="submit"]'
    );

    const errorBox = $('#formError');

    const oldText = submit?.textContent;

    if (submit) {
        submit.disabled = true;
        submit.textContent = 'Guardando en Supabase...';
    }

    if (errorBox) errorBox.textContent = '';

    let success = false;

    try {
        await operation();

        success = true;

        closeModal(true);
        toast(message);

    } catch (error) {
        if (errorBox) {
            errorBox.textContent = error.message;
        } else {
            toast(error.message);
        }

    } finally {
        busy = false;

        if (submit) {
            submit.disabled = false;
            submit.textContent = oldText;
        }
    }

    if (success && refresh && currentUser) {
        await navigate(currentPage, true);
    }
}

// =============================================
// VALIDACIÓN DE CORREO
// =============================================

function validateEmail(input) {
    if (!input) return;

    input.addEventListener('input', () => {
        input.setCustomValidity('');
    });

    input.addEventListener('blur', () => {
        input.setCustomValidity('');

        const email = input.value.trim();

        if (email && !email.includes('@')) {
            input.setCustomValidity(
                'El correo debe contener el símbolo @.'
            );

        } else if (
            email &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            input.setCustomValidity(
                'Ingresa un correo electrónico válido.'
            );
        }

        if (!input.validity.valid) {
            input.reportValidity();
        }
    });
}

// =============================================
// AUTENTICACIÓN
// =============================================

function showLogin() {
    currentUser = null;

    records = [];
    cart = [];
    posClients = [];
    posVariants = [];
    purchaseRows = [];
    purchaseVariants = [];

    pageVersion++;

    $('#appView').classList.add('hidden');
    $('#loginView').classList.remove('hidden');
    $('#content').innerHTML = '';

    closeModal(true);
}

function configureNavigation() {
    const nav = $('.nav');

    if (!nav) return;

    const extra = [
        ['compras', '🛒', 'Compras'],
        ['historialVentas', '📋', 'Historial de ventas'],
        ['movimientos', '📦', 'Movimientos de inventario']
    ];

    for (const [page, icon, label] of extra) {
        if (nav.querySelector(`[data-page="${page}"]`)) {
            continue;
        }

        const element = document.createElement('button');

        element.type = 'button';
        element.dataset.page = page;

        element.innerHTML = `
            <span class="ico">${icon}</span>
            ${esc(label)}
        `;

        nav.appendChild(element);
    }
}

function showApp(user) {
    if (!user) return showLogin();

    currentUser = user;

    configureNavigation();

    $('#loginView').classList.add('hidden');
    $('#appView').classList.remove('hidden');

    $('#userName').textContent = userFullName(user);

    $('#sideUser').textContent =
        user.cargo || 'Colaborador';

    $('#avatar').textContent =
        userFullName(user).charAt(0).toUpperCase();

    document.querySelectorAll('.nav button')
        .forEach(element => {
            element.hidden = !isAdmin() && [
                'empleados',
                'compras',
                'movimientos'
            ].includes(element.dataset.page);

            element.style.display =
                element.hidden ? 'none' : '';
        });

    navigate('dashboard', true);
}

async function login(event) {
    event.preventDefault();

    if (busy) return;

    const email = $('#email').value.trim();
    const password = $('#password').value;

    const submit = event.target.querySelector(
        'button[type="submit"]'
    );

    if (!email || !password) {
        $('#loginError').textContent =
            'Completa todos los campos.';
        return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        $('#loginError').textContent =
            'Ingresa un correo electrónico válido.';
        return;
    }

    busy = true;
    submit.disabled = true;
    submit.textContent = 'Ingresando...';

    let user = null;

    try {
        const response = await post('/api/auth/login', {
            email,
            password
        });

        user = response.user;

        $('#loginError').textContent = '';
        $('#password').value = '';

    } catch (error) {
        $('#loginError').textContent = error.message;

    } finally {
        busy = false;
        submit.disabled = false;
        submit.textContent = 'Ingresar al sistema';
    }

    if (user) showApp(user);
}

async function logout() {
    if (busy) {
        return toast('Espera a que termine la operación.');
    }

    try {
        await post('/api/auth/logout');

        showLogin();

        $('#loginError').textContent = '';

    } catch (error) {
        toast(error.message);
    }
}

// =============================================
// NAVEGACIÓN
// =============================================

async function navigate(page, force = false) {
    if (!currentUser) return;

    if (busy) {
        return toast('Espera a que termine la operación.');
    }

    if (
        ['empleados', 'compras', 'movimientos'].includes(page) &&
        !isAdmin()
    ) {
        return toast('No tienes permisos de administrador.');
    }

    if (
        !force &&
        currentPage === 'ventas' &&
        page !== 'ventas' &&
        cart.length &&
        !confirm('Hay productos en el carrito. ¿Deseas salir?')
    ) {
        return;
    }

    if (page !== 'ventas') cart = [];

    closeModal(true);

    currentPage = page;

    const version = ++pageVersion;

    document.querySelectorAll('.nav button')
        .forEach(element => {
            element.classList.toggle(
                'active',
                element.dataset.page === page ||
                (
                    element.dataset.page === 'inventario' &&
                    [
                        'productos',
                        'variantes',
                        'categorias',
                        'marcas',
                        'proveedores'
                    ].includes(page)
                )
            );
        });

    $('#crumb').textContent = labels[page] || page;

    $('#sidebar')?.classList.remove('open');

    showLoading();

    try {
        switch (page) {
            case 'dashboard':
                return await renderDashboard(version);

            case 'inventario':
                return await renderInventory(version);

            case 'ventas':
                return await renderPOS(version);

            case 'compras':
                return await renderPurchases(version);

            case 'historialVentas':
                return await renderSalesHistory(version);

            case 'movimientos':
                return await renderMovements(version);

            default:
                if (fields[page]) {
                    return await renderTable(page, version);
                }

                showPageError('Módulo no disponible.');
        }

    } catch (error) {
        if (validPage(page, version)) {
            showPageError(error.message);
        }
    }
}

// =============================================
// DASHBOARD
// =============================================

function kpi(label, value, description) {
    return `
        <article class="kpi">
            <label>${esc(label)}</label>
            <strong>${esc(value)}</strong>
            <small>${esc(description)}</small>
        </article>
    `;
}

async function renderDashboard(version) {
    const response = await api('/api/dashboard');

    if (!validPage('dashboard', version)) return;

    const data = response.data || response;

    const low = Array.isArray(data.stock_bajo)
        ? data.stock_bajo
        : [];

    const sales = Array.isArray(data.ventas_recientes)
        ? data.ventas_recientes
        : [];

    const warnings = Array.isArray(data.advertencias)
        ? data.advertencias
        : [];

    $('#content').innerHTML = `
        ${pageHead(
            'Resumen general',
            'Bienvenido, ' + userFullName(currentUser),
            `<span class="pill ${warnings.length ? 'warn' : ''}">
                ${warnings.length
                    ? '● Conexión parcial'
                    : '● Sistema conectado'}
            </span>`
        )}

        ${warnings.length ? `
            <div class="notice">
                Algunos indicadores no pudieron cargarse.

                ${warnings.map(w => `
                    <p>
                        ${esc(w.modulo)}:
                        ${esc(w.error)}
                    </p>
                `).join('')}
            </div>
        ` : ''}

        <div class="kpis">

            ${kpi(
                'Ventas de hoy',
                data.ventas_hoy == null
                    ? '—'
                    : money(data.ventas_hoy),
                'Ventas completadas'
            )}

            ${kpi(
                'Productos activos',
                data.productos ?? '—',
                'Catálogo disponible'
            )}

            ${kpi(
                'Clientes registrados',
                data.clientes ?? '—',
                'Base de clientes'
            )}

            ${kpi(
                'Stock bajo',
                data.stock_bajo == null ? '—' : low.length,
                'Control de existencias'
            )}

            ${kpi(
                'Ventas registradas',
                data.ventas ?? '—',
                'Operaciones completadas'
            )}

            ${isAdmin() ? kpi(
                'Compras recibidas',
                data.compras ?? '—',
                'Operaciones de proveedores'
            ) : ''}

        </div>

        <div class="dash-grid">

            <section class="panel">
                <div class="panel-head">
                    <h3>Ventas recientes</h3>

                    ${button(
                        'Nueva venta',
                        "navigate('ventas')",
                        'gold'
                    )}
                </div>

                ${data.ventas_recientes == null
                    ? '<div class="notice">Ventas no disponibles.</div>'
                    : buildRecords(
                        sales,
                        [
                            'numero_comprobante',
                            'fecha',
                            'total',
                            'estado'
                        ],
                        'ventas',
                        false
                    )
                }

                ${button(
                    'Ver historial',
                    "navigate('historialVentas')"
                )}

            </section>

            <section class="panel">

                <h3>Alertas de inventario</h3>

                ${data.stock_bajo == null
                    ? '<div class="notice">Inventario no disponible.</div>'
                    : low.length
                        ? low.map(v => `
                            <div class="cart-line">
                                <span>
                                    <b>${esc(
                                        v.productos?.nombre ||
                                        v.producto ||
                                        'Producto'
                                    )}</b>

                                    <br>

                                    Talla ${esc(v.talla)}
                                    · ${esc(v.color)}
                                </span>

                                <span class="pill warn">
                                    ${esc(v.stock_actual)} uds.
                                </span>
                            </div>
                        `).join('')
                        : '<div class="empty">Sin alertas de stock.</div>'
                }

                ${button(
                    'Ver inventario',
                    "navigate('inventario')"
                )}

            </section>

        </div>
    `;
}

// =============================================
// TABLAS GENERALES
// =============================================

function columnLabel(column) {
    const names = {
        dni: 'DNI',
        ruc: 'RUC',
        email: 'Correo',
        telefono: 'Teléfono',
        direccion: 'Dirección',
        descripcion: 'Descripción',
        categoria: 'Categoría',
        pais_origen: 'País de origen',
        activo: 'Estado',
        codigo_sku: 'SKU',
        stock_actual: 'Stock actual',
        stock_minimo: 'Stock mínimo',
        precio_compra: 'Precio de compra',
        precio_venta: 'Precio de venta',
        precio_unitario: 'Precio unitario',
        numero_comprobante: 'Comprobante',
        numero_factura: 'Factura',
        metodo_pago: 'Método de pago',
        tipo_movimiento: 'Movimiento',
        razon_social: 'Razón social'
    };

    return names[column] ||
        column.replaceAll('_', ' ')
            .replace(/^./, c => c.toUpperCase());
}

function formatCell(column, value) {
    if (value == null) return '—';

    if (column === 'activo') {
        const active =
            value === true || value === 'true';

        return `
            <span class="pill ${active ? '' : 'bad'}">
                ${active ? 'Activo' : 'Inactivo'}
            </span>
        `;
    }

    if (column === 'estado') {
        const status = String(value).toLowerCase();

        const style =
            status === 'anulada'
                ? 'bad'
                : status === 'pendiente'
                    ? 'warn'
                    : '';

        return `
            <span class="pill ${style}">
                ${esc(
                    status.charAt(0).toUpperCase() +
                    status.slice(1)
                )}
            </span>
        `;
    }

    if (column === 'tipo_movimiento') {
        return `
            <span class="pill ${
                value === 'salida' ? 'warn' : ''
            }">
                ${esc(value)}
            </span>
        `;
    }

    if ([
        'precio_compra',
        'precio_venta',
        'precio_unitario',
        'total',
        'subtotal',
        'salario'
    ].includes(column)) {
        return money(value);
    }

    if ([
        'fecha',
        'created_at',
        'fecha_contratacion'
    ].includes(column)) {
        return esc(date(value));
    }

    return esc(value);
}

function rowActions(table, row) {
    let result = '';

    if (fields[table] && isAdmin()) {
        result += actionButton(
            'Editar', 'edit', table, row.id
        );

        if (table === 'variantes') {
            result += actionButton(
                'Ajustar stock',
                'stock',
                table,
                row.id,
                'gold'
            );
        }

        if (
            table !== 'empleados' ||
            !sameId(row.id, currentUser.id)
        ) {
            result += actionButton(
                'Eliminar',
                'delete',
                table,
                row.id,
                'danger'
            );
        }
    }

    if (table === 'clientes') {
        result += actionButton(
            'Historial',
            'client-history',
            table,
            row.id
        );
    }

    if (['ventas', 'compras'].includes(table)) {
        result += actionButton(
            'Ver detalle',
            'detail',
            table,
            row.id
        );

        const state = String(row.estado).toLowerCase();

        if (
            isAdmin() &&
            (
                (table === 'ventas' && state === 'completada') ||
                (table === 'compras' && state === 'recibida')
            )
        ) {
            result += actionButton(
                'Anular',
                'cancel',
                table,
                row.id,
                'danger'
            );
        }
    }

    return result;
}

function buildRecords(rows, columns, table, actions = true) {
    if (!rows.length) {
        return `
            <div class="empty">
                No hay registros disponibles.
            </div>
        `;
    }

    const showActions = actions && (
        (isAdmin() && Boolean(fields[table])) ||
        ['clientes', 'ventas', 'compras'].includes(table)
    );

    return `
        <div class="table-wrap">
            <table>

                <thead>
                    <tr>
                        ${columns.map(column => `
                            <th>
                                ${esc(columnLabel(column))}
                            </th>
                        `).join('')}

                        ${showActions ? '<th>Acciones</th>' : ''}
                    </tr>
                </thead>

                <tbody>
                    ${rows.map(row => `
                        <tr>
                            ${columns.map(column => `
                                <td>
                                    ${formatCell(column, row[column])}
                                </td>
                            `).join('')}

                            ${showActions ? `
                                <td>
                                    ${rowActions(table, row)}
                                </td>
                            ` : ''}
                        </tr>
                    `).join('')}
                </tbody>

            </table>
        </div>
    `;
}

function attachFilter(inputId, outputId, rows, columns, table, actions = true) {
    const input = document.getElementById(inputId);
    const output = document.getElementById(outputId);

    if (!input || !output) return;

    input.oninput = () => {
        const query = input.value.trim().toLowerCase();

        const filtered = rows.filter(row =>
            columns.some(column =>
                String(row[column] ?? '')
                    .toLowerCase()
                    .includes(query)
            )
        );

        output.innerHTML = buildRecords(
            filtered,
            columns,
            table,
            actions
        );
    };
}

async function renderTable(table, version) {
    const data = await getRecords(table);

    if (!validPage(table, version)) return;

    records = data;

    const columns = tableColumns[table];

    $('#content').innerHTML = `
        ${pageHead(
            labels[table],
            'Información registrada en Supabase.',
            isAdmin()
                ? button(
                    '＋ Nuevo registro',
                    `openForm('${table}')`,
                    'gold'
                )
                : ''
        )}

        <div class="toolbar">

            <input id="filterInput"
                placeholder="Buscar registros...">

            ${button(
                'Actualizar',
                `navigate('${table}')`
            )}

            ${[
                'productos',
                'variantes',
                'categorias',
                'marcas',
                'proveedores'
            ].includes(table)
                ? button(
                    'Volver al inventario',
                    "navigate('inventario')"
                )
                : ''
            }

        </div>

        <section class="panel">
            <div id="recordsTable">
                ${buildRecords(data, columns, table)}
            </div>
        </section>
    `;

    attachFilter(
        'filterInput',
        'recordsTable',
        data,
        columns,
        table
    );
}

// =============================================
// FORMULARIOS CRUD
// =============================================

async function openForm(table, row = {}) {
    if (!isAdmin() || !fields[table] || busy) return;

    const version = pageVersion;

    modal('Cargando formulario...', `
        ${button('Cancelar', 'closeModal()')}
    `);

    const pending = $('#modalRoot').firstElementChild;

    try {
        const relations = {};

        await Promise.all(
            fields[table]
                .filter(item => item[2] === 'relation')
                .map(async item => {
                    relations[item[4]] =
                        await getRecords(item[4]);
                })
        );

        if (
            version !== pageVersion ||
            $('#modalRoot').firstElementChild !== pending
        ) {
            return;
        }

        const controls = fields[table].map(
            ([key, label, type, required, relation]) => {

                let value = row[key] ?? '';

                if (key === 'activo' && value === '') {
                    value = true;
                }

                if (key.startsWith('stock_') && value === '') {
                    value = 0;
                }

                if (
                    key === 'fecha_contratacion' &&
                    !row.id &&
                    !value
                ) {
                    value = today();
                }

                const mandatory =
                    required ||
                    (key === 'password' && !row.id)
                        ? 'required'
                        : '';

                let control = '';

                // El stock existente solo puede modificarse
                // mediante la función de ajuste de inventario.

                if (
                    table === 'variantes' &&
                    row.id &&
                    key === 'stock_actual'
                ) {
                    return field(
                        label,
                        `
                        <input type="number"
                            value="${esc(value)}"
                            readonly>

                        <small class="muted">
                            Utiliza Ajustar stock para modificar
                            las existencias.
                        </small>
                        `
                    );
                }

                if (type === 'relation') {
                    const items = relations[relation]
                        .filter(item =>
                            item.activo !== false ||
                            sameId(item.id, value)
                        );

                    control = `
                        <select name="${key}" ${mandatory}>

                            <option value="">
                                ${items.length
                                    ? 'Seleccionar ' + label
                                    : 'No hay registros'}
                            </option>

                            ${items.map(item => `
                                <option
                                    value="${esc(item.id)}"
                                    ${sameId(item.id, value)
                                        ? 'selected'
                                        : ''}>
                                    ${esc(item.nombre)}
                                </option>
                            `).join('')}

                        </select>
                    `;

                } else if (type === 'boolean') {
                    control = `
                        <select name="${key}">

                            <option value="true"
                                ${String(value) === 'true'
                                    ? 'selected'
                                    : ''}>
                                Activo
                            </option>

                            <option value="false"
                                ${String(value) === 'false'
                                    ? 'selected'
                                    : ''}>
                                Inactivo
                            </option>

                        </select>
                    `;

                } else if (type === 'textarea') {
                    control = `
                        <textarea
                            name="${key}"
                            rows="3"
                            ${mandatory}>${esc(value)}</textarea>
                    `;

                } else {
                    control = `
                        <input
                            name="${key}"
                            type="${type}"
                            value="${esc(
                                key === 'password' ? '' : value
                            )}"
                            ${mandatory}

                            ${type === 'number'
                                ? `min="0" step="${
                                    key.startsWith('stock_')
                                        ? '1'
                                        : '0.01'
                                }"`
                                : ''}

                            ${key === 'dni'
                                ? 'maxlength="8" inputmode="numeric" pattern="[0-9]{8}"'
                                : ''}

                            ${key === 'ruc'
                                ? 'maxlength="11" inputmode="numeric" pattern="[0-9]{11}"'
                                : ''}

                            ${key === 'password'
                                ? 'minlength="6" maxlength="15" autocomplete="new-password"'
                                : ''}
                        >

                        ${key === 'password' && row.id ? `
                            <small class="muted">
                                Dejar vacío para conservar
                                la contraseña actual.
                            </small>
                        ` : ''}
                    `;
                }

                return field(label, control);
            }
        ).join('');

        modalForm(
            `${row.id ? 'Editar' : 'Registrar'} ${labels[table]}`,
            'recordForm',
            `<div class="form-grid">${controls}</div>`
        );

        $('#recordForm').onsubmit = event =>
            saveRecord(event, table, row.id);

        validateEmail(
            $('#recordForm input[name="email"]')
        );

    } catch (error) {
        closeModal(true);
        toast(error.message);
    }
}

// =============================================
// GUARDAR REGISTROS EN SUPABASE
// =============================================

async function saveRecord(event, table, id) {
    event.preventDefault();

    if (!isAdmin() || busy) return;

    const form = event.target;
    const body = {};

    for (const [key, value] of new FormData(form)) {
        const config = fields[table].find(
            item => item[0] === key
        );

        if (!config) continue;

        if (key === 'password') {
            if (value) body[key] = value;

        } else if (config[2] === 'number') {
            body[key] =
                value === '' ? null : Number(value);

        } else if (config[2] === 'boolean') {
            body[key] = value === 'true';

        } else {
            body[key] = value.trim() || null;
        }
    }

    if (table === 'variantes' && id) {
        delete body.stock_actual;
    }

    if (
        body.dni != null &&
        !/^\d{8}$/.test(body.dni)
    ) {
        $('#formError').textContent =
            'El DNI debe contener exactamente 8 números.';
        return;
    }

    if (
        body.ruc != null &&
        !/^\d{11}$/.test(body.ruc)
    ) {
        $('#formError').textContent =
            'El RUC debe contener exactamente 11 números.';
        return;
    }

    if (
        body.email &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)
    ) {
        $('#formError').textContent =
            'Ingresa un correo electrónico válido.';
        return;
    }

    for (const key of ['stock_actual', 'stock_minimo']) {
        if (body[key] === undefined) continue;

        if (
            !Number.isSafeInteger(body[key]) ||
            body[key] < 0 ||
            body[key] > 2147483647
        ) {
            $('#formError').textContent =
                'El stock debe ser un número entero válido.';
            return;
        }
    }

    await executeForm(
        form,
        () => id
            ? put(
                `/api/${table}/${encodeURIComponent(id)}`,
                body
            )
            : post(`/api/${table}`, body),

        id
            ? 'Registro actualizado en Supabase.'
            : 'Registro agregado en Supabase.'
    );
}

async function editRecord(table, id) {
    if (!isAdmin() || busy) return;

    const version = pageVersion;

    try {
        const response = await api(
            `/api/${table}/${encodeURIComponent(id)}`
        );

        if (version !== pageVersion) return;

        const row = response.data || response;

        await openForm(table, row);

    } catch (error) {
        toast(error.message);
    }
}

async function deleteRecord(table, id) {
    if (!isAdmin() || busy) return;

    if (
        table === 'empleados' &&
        sameId(id, currentUser.id)
    ) {
        return toast(
            'No puedes eliminar tu propia cuenta.'
        );
    }

    if (!confirm(
        '¿Seguro que deseas eliminar este registro?\n\n' +
        'El registro será eliminado de Supabase.'
    )) {
        return;
    }

    busy = true;

    let success = false;

    try {
        await api(
            `/api/${table}/${encodeURIComponent(id)}`,
            { method: 'DELETE' }
        );

        success = true;

        toast('Registro eliminado de Supabase.');

    } catch (error) {
        toast(error.message);

    } finally {
        busy = false;
    }

    if (success && currentUser) {
        await navigate(currentPage, true);
    }
}

// =============================================
// INVENTARIO
// =============================================

async function renderInventory(version) {
    const [
        products,
        variants,
        categories,
        brands
    ] = await Promise.all([
        getRecords('productos'),
        getRecords('variantes'),
        getRecords('categorias'),
        getRecords('marcas')
    ]);

    if (!validPage('inventario', version)) return;

    const productRows = products.map(product => ({
        ...product,

        categoria:
            product.categoria ||
            categories.find(
                item => sameId(item.id, product.categoria_id)
            )?.nombre ||
            'Sin categoría',

        marca:
            product.marca ||
            brands.find(
                item => sameId(item.id, product.marca_id)
            )?.nombre ||
            'Sin marca'
    }));

    const variantRows = variants.map(variant => ({
        ...variant,

        producto:
            variant.producto ||
            variant.productos?.nombre ||
            products.find(
                item => sameId(item.id, variant.producto_id)
            )?.nombre ||
            'Producto'
    }));

    const totalStock = variants.reduce(
        (sum, item) =>
            sum + Number(item.stock_actual || 0),
        0
    );

    const lowStock = variants.filter(item =>
        item.activo !== false &&
        Number(item.stock_actual) <= Number(item.stock_minimo)
    );

    const addButton = (table, label) =>
        isAdmin()
            ? button(
                '＋ ' + label,
                `openForm('${table}')`,
                'gold'
            )
            : '';

    $('#content').innerHTML = `
        ${pageHead(
            'Inventario / Productos',
            'Catálogo, tallas y existencias de Supabase.',
            addButton('productos', 'Nuevo producto')
        )}

        <div class="kpis">
            ${kpi('Productos', products.length, 'Registrados')}
            ${kpi('Variantes', variants.length, 'Tallas y colores')}
            ${kpi('Stock total', totalStock, 'Unidades')}
            ${kpi('Stock bajo', lowStock.length, 'Por reponer')}
        </div>

        <div class="toolbar">

            ${button(
                'Actualizar inventario',
                "navigate('inventario')"
            )}

            ${button(
                'Proveedores',
                "navigate('proveedores')"
            )}

            ${isAdmin() ? `
                ${button(
                    'Compras',
                    "navigate('compras')"
                )}

                ${button(
                    'Movimientos',
                    "navigate('movimientos')"
                )}
            ` : ''}

        </div>

        <section class="panel">

            <h3>Productos registrados</h3>

            <div class="toolbar">

                <input id="productSearch"
                    placeholder="Buscar producto...">

                <select id="categoryFilter">

                    <option value="">
                        Todas las categorías
                    </option>

                    ${categories.map(item => `
                        <option value="${esc(item.id)}">
                            ${esc(item.nombre)}
                        </option>
                    `).join('')}

                </select>

                <select id="brandFilter">

                    <option value="">
                        Todas las marcas
                    </option>

                    ${brands.map(item => `
                        <option value="${esc(item.id)}">
                            ${esc(item.nombre)}
                        </option>
                    `).join('')}

                </select>

            </div>

            <div id="productTable">
                ${buildRecords(
                    productRows,
                    tableColumns.productos,
                    'productos'
                )}
            </div>

        </section>

        <section class="panel">

            <div class="panel-head">
                <h3>Existencias por talla</h3>
                ${addButton('variantes', 'Nueva variante')}
            </div>

            <div class="toolbar">
                <input id="variantSearch"
                    placeholder="Buscar talla, color o SKU...">
            </div>

            <div id="variantTable">
                ${buildRecords(
                    variantRows,
                    tableColumns.variantes,
                    'variantes'
                )}
            </div>

        </section>

        <section class="panel">

            <div class="panel-head">
                <h3>Categorías</h3>
                ${addButton('categorias', 'Nueva categoría')}
            </div>

            ${buildRecords(
                categories,
                tableColumns.categorias,
                'categorias'
            )}

        </section>

        <section class="panel">

            <div class="panel-head">
                <h3>Marcas</h3>
                ${addButton('marcas', 'Nueva marca')}
            </div>

            ${buildRecords(
                brands,
                tableColumns.marcas,
                'marcas'
            )}

        </section>
    `;

    function filterProducts() {
        const query =
            $('#productSearch').value.toLowerCase();

        const category = $('#categoryFilter').value;
        const brand = $('#brandFilter').value;

        const filtered = productRows.filter(product =>
            `${product.nombre} ${product.modelo}`
                .toLowerCase()
                .includes(query) &&

            (
                !category ||
                sameId(product.categoria_id, category)
            ) &&

            (
                !brand ||
                sameId(product.marca_id, brand)
            )
        );

        $('#productTable').innerHTML = buildRecords(
            filtered,
            tableColumns.productos,
            'productos'
        );
    }

    $('#productSearch').oninput = filterProducts;
    $('#categoryFilter').onchange = filterProducts;
    $('#brandFilter').onchange = filterProducts;

    attachFilter(
        'variantSearch',
        'variantTable',
        variantRows,
        tableColumns.variantes,
        'variantes'
    );
}

// =============================================
// AJUSTAR STOCK Y REGISTRAR MOVIMIENTO
// =============================================

async function openStockForm(id) {
    if (!isAdmin() || busy) return;

    const version = pageVersion;

    try {
        const response = await api(
            `/api/variantes/${encodeURIComponent(id)}`
        );

        if (version !== pageVersion) return;

        const variant = response.data || response;

        modalForm(
            'Ajustar stock',
            'stockForm',
            `
                <div class="notice">
                    SKU: <b>${esc(variant.codigo_sku)}</b>
                    <br>
                    Talla: ${esc(variant.talla)}
                    <br>
                    Color: ${esc(variant.color)}
                </div>

                ${field(
                    'Stock actual',
                    `<input type="number"
                        value="${esc(variant.stock_actual)}"
                        readonly>`
                )}

                ${field(
                    'Nuevo stock',
                    `<input id="newStock"
                        type="number"
                        min="0"
                        max="2147483647"
                        step="1"
                        value="${esc(variant.stock_actual)}"
                        required>`
                )}

                ${field(
                    'Motivo del ajuste',
                    `<textarea id="stockReason"
                        rows="3"
                        placeholder="Ejemplo: corrección de inventario"
                        required></textarea>`
                )}

                <div id="stockDifference"
                    class="notice">
                    Sin cambios en las existencias.
                </div>
            `,
            'Registrar ajuste'
        );

        $('#newStock').oninput = () => {
            const difference =
                Number($('#newStock').value) -
                Number(variant.stock_actual);

            $('#stockDifference').textContent =
                difference > 0
                    ? `Entrada de ${difference} unidades.`
                    : difference < 0
                        ? `Salida de ${Math.abs(difference)} unidades.`
                        : 'Sin cambios en las existencias.';
        };

        $('#stockForm').onsubmit = async event => {
            event.preventDefault();

            const stock = Number($('#newStock').value);
            const reason = $('#stockReason').value.trim();

            if (
                !Number.isSafeInteger(stock) ||
                stock < 0 ||
                stock > 2147483647 ||
                !reason
            ) {
                $('#formError').textContent =
                    'Ingresa un stock válido y el motivo.';
                return;
            }

            await executeForm(
                event.target,

                () => post(
                    `/api/variantes/${encodeURIComponent(id)}/ajustar-stock`,
                    {
                        stock_actual: stock,
                        motivo: reason
                    }
                ),

                'Stock actualizado y movimiento registrado.'
            );
        };

    } catch (error) {
        toast(error.message);
    }
}

// =============================================
// PUNTO DE VENTA
// =============================================

function normalizeVariant(variant) {
    return {
        ...variant,

        variante_id:
            variant.variante_id || variant.id,

        producto:
            variant.producto ||
            variant.nombre ||
            variant.productos?.nombre ||
            'Producto',

        codigo:
            variant.codigo ||
            variant.productos?.modelo ||
            '',

        sku:
            variant.codigo_sku ||
            variant.sku ||
            '',

        stock: Number(
            variant.stock_actual ??
            variant.stock ??
            0
        ),

        precio_venta: Number(
            variant.precio_venta ??
            variant.productos?.precio_venta ??
            NaN
        )
    };
}

async function renderPOS(version) {
    const [clients, variants] = await Promise.all([
        api('/api/ventas/clientes'),
        api('/api/ventas/variantes')
    ]);

    if (!validPage('ventas', version)) return;

    posClients = asArray(clients);

    posVariants = asArray(variants)
        .map(normalizeVariant)
        .filter(item =>
            item.variante_id &&
            item.activo !== false &&
            item.producto_activo !== false &&
            item.variante_activa !== false &&
            item.stock > 0 &&
            Number.isFinite(item.precio_venta) &&
            item.precio_venta >= 0
        );

    cart = [];

    const sizes = [
        ...new Set(posVariants.map(item => item.talla))
    ].sort((a, b) =>
        String(a).localeCompare(
            String(b),
            'es',
            { numeric: true }
        )
    );

    $('#content').innerHTML = `
        ${pageHead(
            'Punto de venta',
            'Selecciona productos disponibles en Supabase.',
            button('Actualizar catálogo', 'refreshPOS()')
        )}

        <div class="pos-layout">

            <section class="panel">

                <div class="toolbar">

                    <input id="posSearch"
                        placeholder="Buscar producto o SKU...">

                    <select id="posSize">

                        <option value="">
                            Todas las tallas
                        </option>

                        ${sizes.map(size => `
                            <option value="${esc(size)}">
                                ${esc(size)}
                            </option>
                        `).join('')}

                    </select>

                </div>

                <div id="posProducts"
                    class="product-grid">
                    ${productCards(posVariants)}
                </div>

            </section>

            <section class="panel">

                <h3>Detalle de venta</h3>

                ${field(
                    'Cliente',
                    `
                    <select id="posClient">

                        <option value="">
                            Cliente general
                        </option>

                        ${posClients.map(client => `
                            <option value="${esc(client.id)}">
                                ${esc(client.nombres)}
                                ${esc(client.apellidos)}
                                - ${esc(client.dni)}
                            </option>
                        `).join('')}

                    </select>
                    `
                )}

                <div id="cartLines"></div>

                ${field(
                    'Método de pago',
                    `
                    <select id="posMethod">
                        <option value="efectivo">Efectivo</option>
                        <option value="tarjeta">Tarjeta</option>
                        <option value="yape">Yape</option>
                        <option value="plin">Plin</option>
                        <option value="transferencia">
                            Transferencia
                        </option>
                    </select>
                    `
                )}

                ${field(
                    'Descuento (S/)',
                    `<input id="posDiscount"
                        type="number"
                        min="0"
                        step="0.01"
                        value="0">`
                )}

                <div class="total">
                    <span>Subtotal</span>
                    <span id="posSubtotal">S/ 0.00</span>
                </div>

                <div class="total">
                    <span>Descuento</span>
                    <span id="posDiscountTotal">S/ 0.00</span>
                </div>

                <div class="total">
                    <span>IGV (18%)</span>
                    <span id="posTax">S/ 0.00</span>
                </div>

                <div class="total">
                    <span>Total</span>
                    <strong id="posTotal">S/ 0.00</strong>
                </div>

                <button id="saleButton"
                    type="button"
                    class="btn gold full-width"
                    onclick="submitSale()">
                    Registrar venta
                </button>

                ${button(
                    'Historial de ventas',
                    "navigate('historialVentas')"
                )}

            </section>

        </div>
    `;

    $('#posSearch').oninput = filterPOS;
    $('#posSize').onchange = filterPOS;
    $('#posDiscount').oninput = updateCart;

    updateCart();
}

function refreshPOS() {
    if (busy) return;

    if (
        cart.length &&
        !confirm(
            'Actualizar el catálogo vaciará el carrito. ¿Continuar?'
        )
    ) {
        return;
    }

    navigate('ventas', true);
}

function productCards(list) {
    if (!list.length) {
        return `
            <div class="empty">
                No hay productos disponibles con stock.
            </div>
        `;
    }

    return list.map(variant => `
        <button type="button"
            class="product-item"
            data-variant="${esc(variant.variante_id)}">

            <b>${esc(variant.producto)}</b>

            <small>
                ${esc(variant.sku)}
                · Talla ${esc(variant.talla)}
                · ${esc(variant.color)}
            </small>

            <br>

            <small>
                Stock disponible: ${variant.stock}
            </small>

            <div class="product-price">
                ${money(variant.precio_venta)}
            </div>

        </button>
    `).join('');
}

function filterPOS() {
    const query = $('#posSearch').value.toLowerCase();
    const size = $('#posSize').value;

    $('#posProducts').innerHTML = productCards(
        posVariants.filter(variant =>
            (
                !size ||
                String(variant.talla) === size
            ) &&

            `${variant.producto} ${variant.codigo}
             ${variant.sku} ${variant.color}`
                .toLowerCase()
                .includes(query)
        )
    );
}

// =============================================
// CARRITO DE VENTAS
// =============================================

function addCart(id) {
    if (busy) return;

    const variant = posVariants.find(
        item => sameId(item.variante_id, id)
    );

    if (!variant) {
        return toast('Producto no encontrado.');
    }

    const line = cart.find(
        item => sameId(item.variante_id, id)
    );

    if (line) {
        if (line.cantidad >= variant.stock) {
            return toast('Stock máximo alcanzado.');
        }

        line.cantidad++;

    } else {
        cart.push({
            ...variant,
            cantidad: 1
        });
    }

    updateCart();
}

function changeQty(id, amount) {
    if (busy || ![1, -1].includes(amount)) return;

    const line = cart.find(
        item => sameId(item.variante_id, id)
    );

    if (!line) return;

    line.cantidad += amount;

    if (line.cantidad <= 0) {
        cart = cart.filter(
            item => !sameId(item.variante_id, id)
        );

    } else if (line.cantidad > line.stock) {
        line.cantidad = line.stock;

        toast('Stock máximo alcanzado.');
    }

    updateCart();
}

function calculateSubtotal() {
    return cart.reduce(
        (sum, item) =>
            sum +
            Math.round(item.precio_venta * 100) *
            item.cantidad,
        0
    ) / 100;
}

function saleTotals() {
    const subtotal = calculateSubtotal();

    const discount = roundMoney(
        Number($('#posDiscount')?.value || 0)
    );

    const valid =
        Number.isFinite(discount) &&
        discount >= 0 &&
        discount <= subtotal;

    const net = roundMoney(
        subtotal - (valid ? discount : 0)
    );

    const tax = roundMoney(net * 0.18);

    return {
        subtotal,
        discount,
        valid,
        tax,
        total: roundMoney(net + tax)
    };
}

function updateCart() {
    const root = $('#cartLines');

    if (!root) return;

    root.innerHTML = cart.length
        ? cart.map(item => `
            <div class="cart-line">

                <span>

                    <b>${esc(item.producto)}</b>

                    <br>

                    <small class="muted">
                        Talla ${esc(item.talla)}
                        · ${esc(item.color)}
                    </small>

                    <br>

                    ${money(
                        item.precio_venta * item.cantidad
                    )}

                </span>

                <span>

                    <button type="button"
                        class="btn"
                        data-quantity="-1"
                        data-id="${esc(item.variante_id)}"
                        ${busy ? 'disabled' : ''}>
                        −
                    </button>

                    ${item.cantidad}

                    <button type="button"
                        class="btn"
                        data-quantity="1"
                        data-id="${esc(item.variante_id)}"
                        ${busy ? 'disabled' : ''}>
                        +
                    </button>

                </span>

            </div>
        `).join('')
        : `
            <div class="empty">
                Selecciona productos para agregarlos.
            </div>
        `;

    const totals = saleTotals();

    $('#posSubtotal').textContent =
        money(totals.subtotal);

    $('#posDiscountTotal').textContent =
        totals.valid
            ? money(totals.discount)
            : 'Descuento inválido';

    $('#posTax').textContent = money(totals.tax);

    $('#posTotal').textContent = money(totals.total);

    $('#saleButton').disabled =
        busy ||
        !cart.length ||
        !totals.valid;
}

// =============================================
// REGISTRAR VENTA EN SUPABASE
// =============================================

async function submitSale() {
    if (busy || !cart.length) return;

    const totals = saleTotals();

    if (!totals.valid) {
        return toast('Descuento inválido.');
    }

    const body = {
        cliente_id:
            $('#posClient').value || null,

        metodo_pago:
            $('#posMethod').value,

        descuento:
            totals.discount,

        detalle: cart.map(item => ({
            variante_id: item.variante_id,
            cantidad: item.cantidad
        }))
    };

    busy = true;

    const saleButton = $('#saleButton');

    saleButton.textContent = 'Registrando venta...';

    const controls = [
        $('#posClient'),
        $('#posMethod'),
        $('#posDiscount')
    ];

    controls.forEach(control => {
        control.disabled = true;
    });

    updateCart();

    let sale = null;

    try {
        const response = await post('/api/ventas', body);

        sale =
            response.venta ||
            response.data?.venta ||
            response.data ||
            response;

        cart = [];
        posVariants = [];

        toast('Venta registrada correctamente.');

    } catch (error) {
        toast(error.message);

    } finally {
        busy = false;

        saleButton.textContent = 'Registrar venta';

        controls.forEach(control => {
            control.disabled = false;
        });

        updateCart();
    }

    if (sale && currentUser) {
        await navigate('ventas', true);

        if (!currentUser) return;

        modal(
            'Venta registrada correctamente',
            `
                <div class="notice">

                    Comprobante:

                    <b>${esc(
                        sale.numero_comprobante ||
                        sale.numero_boleta ||
                        'No informado'
                    )}</b>

                    <br><br>

                    Subtotal: ${money(sale.subtotal)}

                    <br>

                    Descuento: ${money(sale.descuento)}

                    <br>

                    IGV: ${money(sale.igv)}

                    <br><br>

                    Total:

                    <b>${sale.total == null
                        ? 'No informado'
                        : money(sale.total)
                    }</b>

                </div>

                <div class="modal-actions">

                    ${button(
                        'Ir al Dashboard',
                        "closeModal(); navigate('dashboard')"
                    )}

                    ${button(
                        'Nueva venta',
                        'closeModal()',
                        'gold'
                    )}

                </div>
            `
        );
    }
}

// =============================================
// HISTORIAL DE VENTAS
// =============================================

async function renderSalesHistory(version) {
    const response = await api('/api/ventas/historial?limit=1000');

    if (!validPage('historialVentas', version)) return;

    const sales = asArray(response).map(item => ({
        ...item,

        cliente: item.clientes
            ? userFullName(item.clientes)
            : 'Cliente general'
    }));

    const completed = sales.filter(
        item => item.estado === 'completada'
    );

    const canceled = sales.filter(
        item => item.estado === 'anulada'
    );

    const total = completed.reduce(
        (sum, item) => sum + Number(item.total || 0),
        0
    );

    $('#content').innerHTML = `
        ${pageHead(
            'Historial de ventas',
            'Ventas registradas en la base de datos.',
            button(
                '＋ Nueva venta',
                "navigate('ventas')",
                'gold'
            )
        )}

        <div class="kpis">
            ${kpi('Ventas consultadas', sales.length, 'Registros')}
            ${kpi('Completadas', completed.length, 'Ventas válidas')}
            ${kpi('Anuladas', canceled.length, 'Operaciones revertidas')}
            ${kpi('Importe consultado', money(total), 'Ventas completadas')}
        </div>

        <div class="toolbar">

            <input id="saleSearch"
                placeholder="Buscar comprobante o cliente...">

            ${button(
                'Actualizar',
                "navigate('historialVentas')"
            )}

        </div>

        <section class="panel">
            <div id="salesTable">
                ${buildRecords(
                    sales,
                    tableColumns.ventas,
                    'ventas'
                )}
            </div>
        </section>
    `;

    attachFilter(
        'saleSearch',
        'salesTable',
        sales,
        tableColumns.ventas,
        'ventas'
    );
}

// =============================================
// HISTORIAL DE CLIENTES
// =============================================

async function showClientHistory(id) {
    if (busy) return;

    const version = pageVersion;

    try {
        const [client, response] = await Promise.all([
            api(`/api/clientes/${encodeURIComponent(id)}`),
            api(`/api/clientes/${encodeURIComponent(id)}/historial`)
        ]);

        if (version !== pageVersion) return;

        const sales = asArray(response);

        const total = sales
            .filter(item => item.estado === 'completada')
            .reduce(
                (sum, item) => sum + Number(item.total || 0),
                0
            );

        modal(
            'Historial de ' + userFullName(client.data || client),
            `
                <div class="notice">
                    Importe de ventas consultadas:
                    <b>${money(total)}</b>
                </div>

                ${buildRecords(
                    sales,
                    [
                        'numero_comprobante',
                        'fecha',
                        'metodo_pago',
                        'total',
                        'estado'
                    ],
                    'ventas',
                    false
                )}

                <div class="modal-actions">
                    ${button('Cerrar', 'closeModal()')}
                </div>
            `
        );

    } catch (error) {
        toast(error.message);
    }
}

// =============================================
// COMPRAS
// =============================================

async function renderPurchases(version) {
    const response = await api('/api/historial/compras');

    if (!validPage('compras', version)) return;

    const purchases = asArray(response).map(item => ({
        ...item,

        proveedor:
            item.proveedores?.razon_social ||
            'Proveedor'
    }));

    const received = purchases.filter(
        item => item.estado === 'recibida'
    );

    const canceled = purchases.filter(
        item => item.estado === 'anulada'
    );

    const total = received.reduce(
        (sum, item) => sum + Number(item.total || 0),
        0
    );

    $('#content').innerHTML = `
        ${pageHead(
            'Compras / Proveedores',
            'Registro de compras y entradas de inventario.',
            button(
                '＋ Registrar compra',
                'openPurchaseForm()',
                'gold'
            )
        )}

        <div class="kpis">
            ${kpi('Compras consultadas', purchases.length, 'Registros')}
            ${kpi('Recibidas', received.length, 'Entradas de inventario')}
            ${kpi('Anuladas', canceled.length, 'Operaciones revertidas')}
            ${kpi('Importe consultado', money(total), 'Compras recibidas')}
        </div>

        <div class="toolbar">

            <input id="purchaseSearch"
                placeholder="Buscar factura o proveedor...">

            ${button(
                'Proveedores',
                "navigate('proveedores')"
            )}

            ${button(
                'Actualizar',
                "navigate('compras')"
            )}

        </div>

        <section class="panel">
            <div id="purchaseTable">
                ${buildRecords(
                    purchases,
                    tableColumns.compras,
                    'compras'
                )}
            </div>
        </section>
    `;

    attachFilter(
        'purchaseSearch',
        'purchaseTable',
        purchases,
        tableColumns.compras,
        'compras'
    );
}

async function openPurchaseForm() {
    if (!isAdmin() || busy) return;

    const version = pageVersion;

    modal(
        'Cargando proveedores y productos...',
        button('Cancelar', 'closeModal()')
    );

    const pending = $('#modalRoot').firstElementChild;

    try {
        const [
            providers,
            variants,
            products
        ] = await Promise.all([
            getRecords('proveedores'),
            getRecords('variantes'),
            getRecords('productos')
        ]);

        if (
            version !== pageVersion ||
            $('#modalRoot').firstElementChild !== pending
        ) {
            return;
        }

        purchaseRows = [];

        purchaseVariants = variants
            .map(variant => {
                const product = products.find(
                    item => sameId(
                        item.id,
                        variant.producto_id
                    )
                );

                return {
                    ...variant,

                    producto:
                        product?.nombre ||
                        variant.producto ||
                        'Producto',

                    precio_compra:
                        Number(product?.precio_compra ?? 0),

                    producto_activo:
                        product?.activo
                };
            })
            .filter(item =>
                item.activo !== false &&
                item.producto_activo !== false
            );

        modalForm(
            'Registrar compra',
            'purchaseForm',
            `
                <div class="form-grid">

                    ${field(
                        'Proveedor',
                        `
                        <select id="purchaseProvider" required>

                            <option value="">
                                Seleccionar proveedor
                            </option>

                            ${providers.map(provider => `
                                <option value="${esc(provider.id)}">
                                    ${esc(provider.razon_social)}
                                    - ${esc(provider.ruc)}
                                </option>
                            `).join('')}

                        </select>
                        `
                    )}

                    ${field(
                        'Número de factura',
                        `<input id="purchaseInvoice"
                            type="text"
                            maxlength="50"
                            required>`
                    )}

                </div>

                <h3>Productos de la compra</h3>

                ${field(
                    'Producto y variante',
                    `
                    <select id="purchaseVariant">

                        <option value="">
                            Seleccionar producto
                        </option>

                        ${purchaseVariants.map(item => `
                            <option value="${esc(item.id)}">

                                ${esc(item.producto)}
                                · Talla ${esc(item.talla)}
                                · ${esc(item.color)}
                                · ${esc(item.codigo_sku)}

                            </option>
                        `).join('')}

                    </select>
                    `
                )}

                <div class="form-grid">

                    ${field(
                        'Cantidad',
                        `<input id="purchaseQuantity"
                            type="number"
                            min="1"
                            max="2147483647"
                            step="1"
                            value="1">`
                    )}

                    ${field(
                        'Precio unitario (S/)',
                        `<input id="purchasePrice"
                            type="number"
                            min="0"
                            step="0.01">`
                    )}

                </div>

                ${button(
                    '＋ Agregar producto',
                    'addPurchaseItem()',
                    'gold'
                )}

                <div id="purchaseLines"></div>

                ${field(
                    'Observaciones',
                    `<textarea id="purchaseNotes"
                        rows="3"></textarea>`
                )}

                <div class="total">
                    <span>Total de compra</span>
                    <strong id="purchaseTotal">
                        S/ 0.00
                    </strong>
                </div>
            `,
            'Registrar compra'
        );

        $('#purchaseVariant').onchange = () => {
            const variant = purchaseVariants.find(
                item => sameId(
                    item.id,
                    $('#purchaseVariant').value
                )
            );

            $('#purchasePrice').value = variant
                ? variant.precio_compra.toFixed(2)
                : '';
        };

        $('#purchaseForm').onsubmit = submitPurchase;

        renderPurchaseItems();

    } catch (error) {
        closeModal(true);
        toast(error.message);
    }
}

// =============================================
// DETALLE DE COMPRA
// =============================================

function addPurchaseItem() {
    if (busy) return;

    const id = $('#purchaseVariant').value;

    const variant = purchaseVariants.find(
        item => sameId(item.id, id)
    );

    const quantity = Number($('#purchaseQuantity').value);

    const price = Number($('#purchasePrice').value);

    if (!variant) {
        return toast('Selecciona un producto.');
    }

    if (
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        quantity > 2147483647
    ) {
        return toast('Ingresa una cantidad válida.');
    }

    if (
        $('#purchasePrice').value === '' ||
        !Number.isFinite(price) ||
        price < 0
    ) {
        return toast('Ingresa un precio válido.');
    }

    const unitPrice = roundMoney(price);

    const existing = purchaseRows.find(
        item => sameId(item.variante_id, id)
    );

    if (existing) {
        if (existing.precio_unitario !== unitPrice) {
            return toast(
                'La variante ya fue agregada con otro precio.'
            );
        }

        if (
            existing.cantidad + quantity > 2147483647
        ) {
            return toast('Cantidad demasiado grande.');
        }

        existing.cantidad += quantity;

    } else {
        purchaseRows.push({
            variante_id: variant.id,
            producto: variant.producto,
            talla: variant.talla,
            color: variant.color,
            cantidad: quantity,
            precio_unitario: unitPrice
        });
    }

    $('#purchaseQuantity').value = 1;

    renderPurchaseItems();
}

function removePurchaseItem(index) {
    if (busy) return;

    if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= purchaseRows.length
    ) {
        return;
    }

    purchaseRows.splice(index, 1);

    renderPurchaseItems();
}

function renderPurchaseItems() {
    const root = $('#purchaseLines');

    if (!root) return;

    root.innerHTML = purchaseRows.length
        ? purchaseRows.map((item, index) => `
            <div class="cart-line">

                <span>

                    <b>${esc(item.producto)}</b>

                    <br>

                    Talla ${esc(item.talla)}
                    · ${esc(item.color)}

                    <br>

                    ${item.cantidad} ×
                    ${money(item.precio_unitario)}

                </span>

                <span>

                    <b>${money(
                        item.cantidad * item.precio_unitario
                    )}</b>

                    <button type="button"
                        class="btn danger"
                        data-remove-purchase="${index}">
                        Quitar
                    </button>

                </span>

            </div>
        `).join('')
        : `
            <div class="empty">
                Agrega productos a la compra.
            </div>
        `;

    const total = purchaseRows.reduce(
        (sum, item) =>
            sum + item.cantidad *
            Math.round(item.precio_unitario * 100),
        0
    ) / 100;

    $('#purchaseTotal').textContent = money(total);
}

// =============================================
// REGISTRAR COMPRA EN SUPABASE
// =============================================

async function submitPurchase(event) {
    event.preventDefault();

    if (!isAdmin() || busy) return;

    const provider = $('#purchaseProvider').value;

    const invoice = $('#purchaseInvoice').value.trim();

    if (!provider || !invoice) {
        $('#formError').textContent =
            'Selecciona el proveedor e ingresa la factura.';
        return;
    }

    if (!purchaseRows.length) {
        $('#formError').textContent =
            'Agrega al menos un producto.';
        return;
    }

    const body = {
        proveedor_id: provider,

        numero_factura: invoice,

        observaciones:
            $('#purchaseNotes').value.trim() || null,

        detalle: purchaseRows.map(item => ({
            variante_id: item.variante_id,
            cantidad: item.cantidad,
            precio_unitario: item.precio_unitario
        }))
    };

    await executeForm(
        event.target,

        async () => {
            await post('/api/compras/registrar', body);

            purchaseRows = [];
            purchaseVariants = [];
        },

        'Compra registrada. Stock actualizado en Supabase.'
    );
}

// =============================================
// CONSULTAR DETALLES DE VENTAS Y COMPRAS
// =============================================

async function showOperationDetail(table, id) {
    if (busy) return;

    if (!['ventas', 'compras'].includes(table)) return;

    if (table === 'compras' && !isAdmin()) return;

    const version = pageVersion;

    try {
        const [operationResponse, detailResponse] =
            await Promise.all([
                api(`/api/${table}/${encodeURIComponent(id)}`),
                api(`/api/${table}/${encodeURIComponent(id)}/detalle`)
            ]);

        if (version !== pageVersion) return;

        const operation =
            operationResponse.data || operationResponse;

        const details = asArray(detailResponse)
            .map(item => ({
                ...item,

                producto:
                    item.variantes?.productos?.nombre ||
                    'Producto',

                talla:
                    item.variantes?.talla,

                color:
                    item.variantes?.color,

                codigo_sku:
                    item.variantes?.codigo_sku
            }));

        modal(
            table === 'ventas'
                ? 'Detalle de venta'
                : 'Detalle de compra',
            `
                <div class="notice">

                    Documento:

                    <b>${esc(
                        operation.numero_comprobante ||
                        operation.numero_factura
                    )}</b>

                    <br>

                    Fecha: ${esc(date(operation.fecha))}

                    <br>

                    Estado: ${esc(operation.estado)}

                </div>

                ${buildRecords(
                    details,
                    [
                        'producto',
                        'talla',
                        'color',
                        'codigo_sku',
                        'cantidad',
                        'precio_unitario',
                        'subtotal'
                    ],
                    table,
                    false
                )}

                <div class="total">
                    <span>Total registrado</span>
                    <strong>${money(operation.total)}</strong>
                </div>

                <div class="modal-actions">
                    ${button('Cerrar', 'closeModal()')}
                </div>
            `
        );

    } catch (error) {
        toast(error.message);
    }
}

// =============================================
// ANULAR OPERACIONES
// =============================================

async function cancelOperation(table, id) {
    if (!isAdmin() || busy) return;

    if (!['ventas', 'compras'].includes(table)) return;

    const message = table === 'ventas'
        ? '¿Anular esta venta? Se devolverá el stock al inventario.'
        : '¿Anular esta compra? Se descontará el stock ingresado.';

    if (!confirm(message)) return;

    busy = true;

    let success = false;

    try {
        const response = await post(
            `/api/${table}/${encodeURIComponent(id)}/anular`
        );

        success = true;

        toast(
            response.mensaje ||
            'Operación anulada correctamente.'
        );

    } catch (error) {
        toast(error.message);

    } finally {
        busy = false;
    }

    if (success && currentUser) {
        await navigate(currentPage, true);
    }
}

// =============================================
// MOVIMIENTOS DE INVENTARIO
// =============================================

async function renderMovements(version) {
    const response = await api('/api/historial/movimientos');

    if (!validPage('movimientos', version)) return;

    const movements = asArray(response).map(item => ({
        ...item,

        producto:
            item.variantes?.productos?.nombre ||
            'Producto',

        talla:
            item.variantes?.talla,

        color:
            item.variantes?.color,

        empleado: item.empleados
            ? userFullName(item.empleados)
            : 'Sistema'
    }));

    const entries = movements
        .filter(item => item.tipo_movimiento === 'entrada')
        .reduce(
            (sum, item) => sum + Number(item.cantidad || 0),
            0
        );

    const exits = movements
        .filter(item => item.tipo_movimiento === 'salida')
        .reduce(
            (sum, item) => sum + Number(item.cantidad || 0),
            0
        );

    $('#content').innerHTML = `
        ${pageHead(
            'Movimientos de inventario',
            'Historial real de entradas, salidas y ajustes.',
            button(
                'Actualizar',
                "navigate('movimientos')"
            )
        )}

        <div class="kpis">

            ${kpi(
                'Movimientos consultados',
                movements.length,
                'Registros'
            )}

            ${kpi(
                'Entradas',
                entries,
                'Unidades consultadas'
            )}

            ${kpi(
                'Salidas',
                exits,
                'Unidades consultadas'
            )}

        </div>

        <div class="toolbar">

            <input id="movementSearch"
                placeholder="Buscar producto o referencia...">

            <select id="movementType">
                <option value="">Todos los movimientos</option>
                <option value="entrada">Entradas</option>
                <option value="salida">Salidas</option>
                <option value="ajuste">Ajustes</option>
            </select>

            ${button(
                'Volver al inventario',
                "navigate('inventario')"
            )}

        </div>

        <section class="panel">

            <div id="movementTable">
                ${buildRecords(
                    movements,
                    tableColumns.movimientos,
                    'movimientos',
                    false
                )}
            </div>

        </section>
    `;

    function filterMovements() {
        const query =
            $('#movementSearch').value.toLowerCase();

        const type = $('#movementType').value;

        const filtered = movements.filter(item =>
            (
                !type ||
                item.tipo_movimiento === type
            ) &&

            tableColumns.movimientos.some(column =>
                String(item[column] ?? '')
                    .toLowerCase()
                    .includes(query)
            )
        );

        $('#movementTable').innerHTML = buildRecords(
            filtered,
            tableColumns.movimientos,
            'movimientos',
            false
        );
    }

    $('#movementSearch').oninput = filterMovements;
    $('#movementType').onchange = filterMovements;
}

// =============================================
// CAMBIAR CONTRASEÑA
// =============================================

function openPasswordForm() {
    if (!currentUser || busy) return;

    modalForm(
        'Cambiar contraseña',
        'passwordForm',
        `
            ${field(
                'Contraseña actual',
                `<input id="currentPassword"
                    type="password"
                    autocomplete="current-password"
                    required>`
            )}

            ${field(
                'Nueva contraseña',
                `<input id="newPassword"
                    type="password"
                    minlength="6"
                    maxlength="15"
                    autocomplete="new-password"
                    required>`
            )}

            ${field(
                'Confirmar nueva contraseña',
                `<input id="confirmPassword"
                    type="password"
                    minlength="6"
                    maxlength="15"
                    autocomplete="new-password"
                    required>`
            )}

            <small class="muted">
                La contraseña debe tener entre 6 y 15 caracteres.
            </small>
        `,
        'Actualizar contraseña'
    );

    $('#passwordForm').onsubmit = changePassword;
}

async function changePassword(event) {
    event.preventDefault();

    if (busy) return;

    const current = $('#currentPassword').value;
    const next = $('#newPassword').value;
    const confirmation = $('#confirmPassword').value;

    if (next.length < 6 || next.length > 15) {
        $('#formError').textContent =
            'La contraseña debe tener entre 6 y 15 caracteres.';
        return;
    }

    if (next !== confirmation) {
        $('#formError').textContent =
            'Las contraseñas no coinciden.';
        return;
    }

    if (current === next) {
        $('#formError').textContent =
            'La nueva contraseña debe ser diferente.';
        return;
    }

    await executeForm(
        event.target,

        () => post('/api/auth/password', {
            currentPassword: current,
            newPassword: next
        }),

        'Contraseña actualizada correctamente en Supabase.',

        false
    );
}

// =============================================
// EVENTOS DE BOTONES
// =============================================

function handleActions(event) {
    const element = event.target.closest(
        '[data-action], [data-variant], ' +
        '[data-quantity], [data-remove-purchase]'
    );

    if (!element || element.disabled || busy) return;

    if (element.dataset.variant !== undefined) {
        addCart(element.dataset.variant);
        return;
    }

    if (element.dataset.quantity !== undefined) {
        changeQty(
            element.dataset.id,
            Number(element.dataset.quantity)
        );
        return;
    }

    if (element.dataset.removePurchase !== undefined) {
        removePurchaseItem(
            Number(element.dataset.removePurchase)
        );
        return;
    }

    const { action, table, id } = element.dataset;

    switch (action) {
        case 'edit':
            editRecord(table, id);
            break;

        case 'delete':
            deleteRecord(table, id);
            break;

        case 'stock':
            openStockForm(id);
            break;

        case 'detail':
            showOperationDetail(table, id);
            break;

        case 'cancel':
            cancelOperation(table, id);
            break;

        case 'client-history':
            showClientHistory(id);
            break;
    }
}

// =============================================
// INICIAR APLICACIÓN
// =============================================

async function initializeApp() {
    configureNavigation();

    $('#loginForm').addEventListener('submit', login);

    validateEmail($('#email'));

    $('#logoutBtn')?.addEventListener('click', logout);

    $('#passwordBtn')?.addEventListener(
        'click',
        openPasswordForm
    );

    $('.nav')?.addEventListener('click', event => {
        const element = event.target.closest('[data-page]');

        if (element && !element.hidden) {
            navigate(element.dataset.page);
        }
    });

    $('#mobileMenu')?.addEventListener('click', () => {
        $('#sidebar')?.classList.toggle('open');
    });

    $('#content').addEventListener(
        'click',
        handleActions
    );

    $('#modalRoot').addEventListener(
        'click',
        event => {
            handleActions(event);

            if (event.target.classList.contains('modal-back')) {
                closeModal();
            }
        }
    );

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            closeModal();
        }
    });

    try {
        const response = await api('/api/auth/me');

        if (response.user) {
            showApp(response.user);
        } else {
            showLogin();
        }

    } catch {
        showLogin();
    }
}

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        initializeApp
    );
} else {
    initializeApp();
}

// =============================================
// FIN DEL SISTEMA PLATANITOS
// =============================================