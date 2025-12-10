require('dotenv').config();

const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcrypt');
const PDFDocument = require('pdfkit');

const nodemailer = require('nodemailer');

const app = express();
const port = 3000;
const saltRounds = 10;

// --- Configuración de CORS ---
const corsOptions = {
  origin: 'http://localhost:4200',
  optionsSuccessStatus: 200
};

app.use((req,res,next) => { console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`); next(); });

app.use(cors({
  origin: 'http://localhost:4200',
  methods: ['GET','POST','OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 200
}));

app.use(express.json());

function normalizeCuenta(v) {
  return String(v ?? '').replace(/\s+/g,'').trim();
}

// --- CONEXIÓN A LA BASE DE DATOS (Pool) ---
const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'Torrescinco5', // Asegúrate que esta sea tu contraseña
    database: 'InnovaBank',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});
console.log('Pool de conexiones a InnovaBank creado y listo.');

// --- CONFIGURACIÓN DE NODEMAILER ---
const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});
console.log('Transportador de correo configurado.');


// --- FUNCIÓN PARA GENERAR PDF (PARA EMAIL) ---
async function generarComprobantePDF(datos) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'Letter', margin: 50 });
    const buffers = [];
    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', (err) => reject(err));

    doc.fontSize(20).text('Comprobante de Transferencia (Email)', { align: 'center' });
    doc.moveDown(2);
    doc.fontSize(12).text(`Fecha: ${new Date().toLocaleString('es-MX')}`);
    doc.text('Banco: InnovaBank');
    doc.moveDown();
    doc.font('Helvetica-Bold').text('Ordenante');
    doc.font('Helvetica').text(`Nombre: ${datos.nombreOrdenante}`);
    doc.text(`Cuenta: **** ${datos.cuentaOrigen.slice(-4)}`);
    doc.moveDown();
    doc.font('Helvetica-Bold').text('Beneficiario');
    doc.font('Helvetica').text(`Nombre: ${datos.nombreBeneficiario}`);
    doc.text(`Cuenta: ${datos.numeroCuentaDestino}`);
    doc.text(`Banco: ${datos.banco}`);
    doc.moveDown();
    doc.font('Helvetica-Bold').text('Detalle de la Operación');
    doc.font('Helvetica').text(`Concepto: ${datos.concepto}`);
    doc.text(`Monto: $${Number(datos.monto).toFixed(2)} MXN`);
    doc.text(`Comisión: $${Number(datos.comision).toFixed(2)} MXN`);
    doc.moveDown();
    doc.fontSize(14).font('Helvetica-Bold').text(`Total: $${(Number(datos.monto) + Number(datos.comision)).toFixed(2)} MXN`, { align: 'right' });
    doc.end();
  });
}


// --- FUNCIÓN PARA ENVIAR CORREO ---
async function enviarCorreoConAdjunto(para, asunto, cuerpoHtml, pdfBuffer, nombreArchivo) {
  const mailOptions = {
    from: `"InnovaBank" <${process.env.EMAIL_USER}>`, 
    to: para,                                          
    subject: asunto,                                   
    html: cuerpoHtml,                                  
    attachments: [
      {
        filename: nombreArchivo,
        content: pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  };
  try {
    let info = await transporter.sendMail(mailOptions);
    console.log(`Correo de comprobante enviado a ${para}: ${info.messageId}`);
    return info;
  } catch (error) {
    console.error(`Error al enviar correo a ${para}:`, error);
    throw error;
  }
}

// =================================================================
// ==      RUTA DE LOGIN (Optimizada para Pool)                   ==
// =================================================================
app.post('/login', (req, res) => {
    const { email, password } = req.body;
    const sql = 'SELECT id_usuario, id_rol, contraseña FROM Usuario WHERE correo = ?';
    
    // db.query() está bien aquí porque es una sola consulta
    db.query(sql, [email], (err, results) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Error en el servidor' });
        if (results.length > 0) {
            const user = results[0];
            bcrypt.compare(password, user.contraseña, (err, isMatch) => {
                if (err) return res.status(500).json({ status: 'error', message: 'Error en el servidor' });
                if (isMatch) {
                    res.json({ status: 'success', message: 'Login exitoso', id_usuario: user.id_usuario, id_rol: user.id_rol });
                } else {
                    res.status(401).json({ status: 'error', message: 'Correo o contraseña incorrectos' });
                }
            });
        } else {
            res.status(401).json({ status: 'error', message: 'Correo o contraseña incorrectos' });
        }
    });
});


// ================================================================
// HELPER: Asegurar tipo de movimiento (único)
// ================================================================
function ensureTipoMovimiento(connection, descripcion, callback) {
  const sel = 'SELECT id_tipo_movimiento FROM Tipo_Movimiento WHERE descripcion = ? LIMIT 1';
  connection.query(sel, [descripcion], (err, rows) => {
    if (err) return callback(err);
    if (rows.length) return callback(null, rows[0].id_tipo_movimiento);
    const ins = 'INSERT INTO Tipo_Movimiento (descripcion) VALUES (?)';
    connection.query(ins, [descripcion], (e2, r2) => {
      if (e2) return callback(e2);
      callback(null, r2.insertId);
    });
  });
}


// =================================================================
// ==      RUTA DE REGISTRO (Correcta, usa getConnection)         ==
// =================================================================
app.post('/api/register', (req, res) => {
    const { nombre, apellidoPaterno, apellidoMaterno, telefono, email, fechaNacimiento, password } = req.body;
    
    db.getConnection((err, connection) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Error de conexión con la base de datos' });
        
        const checkEmailSql = 'SELECT * FROM Usuario WHERE correo = ?';
        connection.query(checkEmailSql, [email], (err, results) => {
            if (err) { connection.release(); return res.status(500).json({ status: 'error', message: 'Error en el servidor' }); }
            if (results.length > 0) { connection.release(); return res.status(409).json({ status: 'error', message: 'El correo electrónico ya está registrado' }); }

            bcrypt.hash(password, saltRounds, (err, hashedPassword) => {
                if (err) { connection.release(); return res.status(500).json({ status: 'error', message: 'Error al procesar el registro' }); }

                connection.beginTransaction(err => {
                    if (err) { connection.release(); return res.status(500).json({ status: 'error', message: 'Error en el servidor' }); }
                    const usuarioSql = `INSERT INTO Usuario (nombre, apellido_paterno, apellido_materno, correo, contraseña, id_rol) VALUES (?, ?, ?, ?, ?, 3)`;
                    connection.query(usuarioSql, [nombre, apellidoPaterno, apellidoMaterno || null, email, hashedPassword], (err, usuarioResult) => {
                        if (err) return connection.rollback(() => { connection.release(); res.status(500).json({ status: 'error', message: 'Error al crear el usuario' }); });
                        const nuevoUsuarioId = usuarioResult.insertId;
                        const clienteSql = `INSERT INTO Cliente (id_usuario, tipo_documento, numero_documento, fecha_nacimiento, telefono, id_ejecutivo_asignado) VALUES (?, 'PENDIENTE', 'PENDIENTE', ?, ?, NULL)`;
                        connection.query(clienteSql, [nuevoUsuarioId, fechaNacimiento, telefono], (err, clienteResult) => {
                            if (err) return connection.rollback(() => { connection.release(); res.status(500).json({ status: 'error', message: 'Error al crear el cliente' }); });
                            const nuevoClienteId = clienteResult.insertId;
                            const cuentaSql = `INSERT INTO Cuenta (id_cliente, id_tipo_cuenta, numero_cuenta, saldo, fecha_apertura, estado) VALUES (?, 1, ?, 0.00, CURDATE(), 'Activa')`;
                            const numeroCuenta = '4' + Math.random().toString().slice(2, 18);
                            connection.query(cuentaSql, [nuevoClienteId, numeroCuenta], (err, cuentaResult) => {
                                if (err) return connection.rollback(() => { connection.release(); res.status(500).json({ status: 'error', message: 'Error al crear la cuenta de ahorro' }); });
                                const nuevaCuentaId = cuentaResult.insertId;
                                const tarjetaSql = `INSERT INTO Tarjeta (id_cuenta, tipo, numero_tarjeta, fecha_vencimiento, estado) VALUES (?, 'Debito', ?, ?, 'Activa')`;
                                const nuevoNumeroTarjeta = '4' + Math.random().toString().slice(2, 16);
                                const fechaVencimiento = new Date();
                                fechaVencimiento.setFullYear(fechaVencimiento.getFullYear() + 3);
                                const fechaVencimientoSql = fechaVencimiento.toISOString().slice(0, 10);
                                connection.query(tarjetaSql, [nuevaCuentaId, nuevoNumeroTarjeta, fechaVencimientoSql], (err, tarjetaResult) => {
                                    if (err) return connection.rollback(() => { connection.release(); res.status(500).json({ status: 'error', message: 'Error al crear la tarjeta de débito' }); });
                                    connection.commit(err => {
                                        if (err) return connection.rollback(() => { connection.release(); res.status(500).json({ status: 'error', message: 'Error al finalizar el registro' }); });
                                        connection.release();
                                        res.status(201).json({ status: 'success', message: 'Cliente registrado exitosamente', newUserId: nuevoUsuarioId });
                                    });
                                });
                            });
                        });
                    });
                });
            });
        });
    });
});

// =================================================================
// ==      RUTA DASHBOARD CLIENTE (REESCRITA PARA POOL)           ==
// =================================================================
app.get('/api/dashboard/cliente/:id', (req, res) => {
    const idUsuario = req.params.id;
    let dashboardData = { cliente: null, cuentas: [], movimientos: [] }; // 1. Quité 'oferta'

    db.getConnection((err, connection) => {
        if (err) { 
            console.error('Error getting connection', err); 
            return res.status(500).json({ message: 'Error de conexión', error: err }); 
        }

        const clienteSql = `SELECT u.nombre, u.apellido_paterno, r.nombre AS rol FROM Usuario u JOIN Rol r ON u.id_rol = r.id_rol WHERE u.id_usuario = ?`;
        connection.query(clienteSql, [idUsuario], (err, clienteResults) => {
            if (err) { 
                connection.release(); 
                return res.status(500).json({ message: 'Error obteniendo datos del cliente', error: err }); 
            }
            if (clienteResults.length === 0) { 
                connection.release(); 
                return res.status(404).json({ message: 'Cliente no encontrado' }); 
            }
            dashboardData.cliente = clienteResults[0];

            const cuentasSql = `SELECT c.id_cuenta, tc.descripcion AS descripcion_tipo, c.numero_cuenta, c.saldo, t.tipo AS tarjeta_tipo, t.numero_tarjeta, t.fecha_vencimiento, t.limite_credito FROM Cuenta c JOIN Tipo_Cuenta tc ON c.id_tipo_cuenta = tc.id_tipo_cuenta LEFT JOIN Tarjeta t ON c.id_cuenta = t.id_cuenta JOIN Cliente cl ON c.id_cliente = cl.id_cliente WHERE cl.id_usuario = ?`;
            connection.query(cuentasSql, [idUsuario], (err, cuentasResults) => {
                if (err) { 
                    connection.release(); 
                    return res.status(500).json({ message: 'Error obteniendo cuentas', error: err }); 
                }
                
                const idCuentas = cuentasResults.map(c => c.id_cuenta);
                dashboardData.cuentas = cuentasResults.map(row => ({
                    id_cuenta: row.id_cuenta,
                    descripcion_tipo: row.descripcion_tipo,
                    numero_cuenta: '**** **** **** ' + row.numero_cuenta.slice(-4),
                    saldo: parseFloat(row.saldo),
                    tarjeta: row.tarjeta_tipo ? { 
                        tipo: row.tarjeta_tipo, 
                        numero_tarjeta: row.numero_tarjeta, 
                        fecha_vencimiento: row.fecha_vencimiento, 
                        limite_credito: row.limite_credito 
                    } : null
                }));

                // ====================================================
                // AQUÍ ELIMINÉ TODA LA PARTE DE "ofertaSql"
                // Pasamos directo a ver si hay cuentas para buscar movimientos
                // ====================================================

                if (idCuentas.length === 0) {
                    connection.release();
                    return res.json(dashboardData);
                }

                const movimientosSql = `SELECT tm.descripcion AS tipo, m.monto, m.fecha_movimiento, m.descripcion FROM Movimiento m JOIN Tipo_Movimiento tm ON m.id_tipo_movimiento = tm.id_tipo_movimiento WHERE m.id_cuenta IN (?) ORDER BY m.fecha_movimiento DESC LIMIT 5`;
                connection.query(movimientosSql, [idCuentas], (err, movimientosResults) => {
                    connection.release();
                    if (err) { 
                        return res.status(500).json({ message: 'Error obteniendo movimientos', error: err }); 
                    }
                    dashboardData.movimientos = movimientosResults.map(mov => ({ ...mov, monto: parseFloat(mov.monto) }));
                    res.json(dashboardData);
                });
            });
        });
    });
});

// =================================================================
// ==      RUTA DASHBOARD GERENTE (REESCRITA PARA POOL)           ==
// =================================================================
app.get('/api/dashboard/gerente/:id', (req, res) => {
    const idGerente = req.params.id;
    let dashboardData = { gerente: null, estadisticas: null, equipo: [], decisionesPendientes: [] };

    db.getConnection((err, connection) => {
        if (err) { console.error('Error getting connection', err); return res.status(500).json({ message: 'Error de conexión', error: err }); }

        const gerenteSql = `SELECT u.nombre, u.apellido_paterno, r.nombre AS rol FROM Usuario u JOIN Rol r ON u.id_rol = r.id_rol WHERE u.id_usuario = ?`;
        connection.query(gerenteSql, [idGerente], (err, gerenteResults) => {
            if (err) { connection.release(); console.error('Error gerenteSql', err); return res.status(500).json({ message: 'Error obteniendo datos del gerente', error: err }); }
            if (gerenteResults.length === 0) { connection.release(); return res.status(404).json({ message: 'Gerente no encontrado' }); }
            dashboardData.gerente = gerenteResults[0];

            const equipoSql = `SELECT u.id_usuario AS id, u.nombre, u.apellido_paterno, r.nombre AS rol FROM Usuario u JOIN Rol r ON u.id_rol = r.id_rol WHERE u.id_gerente_asignado = ? AND r.nombre = 'Ejecutivo'`;
            connection.query(equipoSql, [idGerente], (err, equipoResults) => {
                if (err) { connection.release(); console.error('Error equipoSql', err); return res.status(500).json({ message: 'Error obteniendo equipo', error: err }); }
                dashboardData.equipo = equipoResults.map(ejecutivo => ({
                    id: ejecutivo.id,
                    iniciales: `${ejecutivo.nombre.charAt(0)}${ejecutivo.apellido_paterno.charAt(0)}`, 
                    nombre: `${ejecutivo.nombre} ${ejecutivo.apellido_paterno}`,
                    rol: ejecutivo.rol,
                    performance: 'Excelente'
                }));

                const solicitudesSql = `SELECT s.id_solicitud AS id, s.tipo_solicitud AS titulo, s.descripcion_detalle AS detalle, s.fecha_solicitud AS fecha, s.monto FROM Solicitud s WHERE s.estado = 'Pendiente'`;
                connection.query(solicitudesSql, (err, solicitudesResults) => {
                    if (err) { connection.release(); console.error('Error solicitudesSql', err); return res.status(500).json({ message: 'Error obteniendo solicitudes', error: err }); }
                    dashboardData.decisionesPendientes = solicitudesResults.map(sol => ({
                        id: sol.id,
                        titulo: sol.titulo,
                        detalle: `${sol.detalle} - $${parseFloat(sol.monto).toFixed(2)}`,
                        fecha: new Date(sol.fecha).toLocaleDateString('es-ES') 
                    }));

                    const clientesActivosSql = "SELECT COUNT(*) AS totalClientes FROM Cliente";
                    connection.query(clientesActivosSql, (err, clientesRes) => {
                        if (err) { connection.release(); console.error('Error clientesActivosSql', err); return res.status(500).json({ message: 'Error contando clientes', error: err }); }
                        
                        const carteraTotalSql = "SELECT SUM(saldo) AS carteraTotal FROM Cuenta";
                        connection.query(carteraTotalSql, (err, carteraRes) => {
                            connection.release(); // ¡Liberamos la conexión al final!
                            if (err) { console.error('Error carteraTotalSql', err); return res.status(500).json({ message: 'Error sumando cartera', error: err }); }
                            const carteraNum = carteraRes[0].carteraTotal || 0;
                            const carteraFormateada = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(carteraNum);
                            dashboardData.estadisticas = {
                                carteraTotal: carteraFormateada,
                                clientesActivos: clientesRes[0].totalClientes || 0,
                                ejecutivosACargo: dashboardData.equipo.length
                            };
                            res.json(dashboardData);
                        });
                    });
                });
            });
        });
    });
});

// =================================================================
// ==      RUTA DASHBOARD EJECUTIVO (REESCRITA PARA POOL)         ==
// =================================================================
app.get('/api/dashboard/ejecutivo/:id', (req, res) => {
    const idEjecutivo = req.params.id;
    // <--- AÑADIR decisionesPendientes
    let dashboardData = { ejecutivo: null, estadisticas: null, clientesAsignados: [], decisionesPendientes: [] }; 

    db.getConnection((err, connection) => {
        if (err) { 
            console.error('Error getting connection', err); 
            return res.status(500).json({ message: 'Error de conexión', error: err }); 
        }

        const ejecutivoSql = `SELECT u.nombre, u.apellido_paterno, r.nombre AS rol FROM Usuario u JOIN Rol r ON u.id_rol = r.id_rol WHERE u.id_usuario = ?`;
        connection.query(ejecutivoSql, [idEjecutivo], (err, ejecutivoResults) => {
            if (err) { 
                connection.release(); 
                console.error('Error ejecutivoSql', err); 
                return res.status(500).json({ message: 'Error obteniendo datos del ejecutivo', error: err }); 
            }
            if (ejecutivoResults.length === 0) { 
                connection.release(); 
                return res.status(404).json({ message: 'Ejecutivo no encontrado' }); 
            }
            dashboardData.ejecutivo = ejecutivoResults[0];

            const clientesSql = `SELECT u.nombre, u.apellido_paterno, u.apellido_materno, s.tipo_solicitud, s.estado FROM Cliente c JOIN Usuario u ON c.id_usuario = u.id_usuario LEFT JOIN (SELECT id_cliente, tipo_solicitud, estado, ROW_NUMBER() OVER(PARTITION BY id_cliente ORDER BY fecha_solicitud DESC) as rn FROM Solicitud WHERE estado = 'Pendiente') s ON c.id_cliente = s.id_cliente AND s.rn = 1 WHERE c.id_ejecutivo_asignado = ?`;
            connection.query(clientesSql, [idEjecutivo], (err, clientesResults) => {
                if (err) { 
                    connection.release(); 
                    console.error('Error clientesSql', err); 
                    return res.status(500).json({ message: 'Error obteniendo clientes asignados', error: err }); 
                }
                
                dashboardData.clientesAsignados = clientesResults.map(cliente => {
                    let info = 'Cliente desde 2023';
                    let estado = 'Activo';
                    if (cliente.tipo_solicitud) {
                        info = `Solicitó ${cliente.tipo_solicitud}`;
                        estado = cliente.estado;
                    }
                    return {
                        nombre: `${cliente.nombre} ${cliente.apellido_paterno} ${cliente.apellido_materno || ''}`.trim(),
                        info: info,
                        estado: estado
                    };
                });

                // --- ¡NUEVA CONSULTA DE SOLICITUDES (decisionesPendientes)! ---
                const solicitudesSql = `
                    SELECT s.id_solicitud, s.tipo_solicitud, s.descripcion_detalle, s.monto, s.fecha_solicitud,
                           u.nombre, u.apellido_paterno
                    FROM Solicitud s
                    JOIN Cliente c ON s.id_cliente = c.id_cliente
                    JOIN Usuario u ON c.id_usuario = u.id_usuario
                    WHERE s.estado = 'Pendiente'
                    ORDER BY s.fecha_solicitud ASC
                `;
                connection.query(solicitudesSql, (err, solicitudesResults) => {
                    if (err) { 
                        connection.release(); 
                        console.error('Error solicitudesSql', err);
                        return res.status(500).json({ message: 'Error obteniendo solicitudes', error: err }); 
                    }

                    dashboardData.decisionesPendientes = solicitudesResults.map(sol => ({
                        id: sol.id_solicitud,
                        titulo: `${sol.tipo_solicitud} - ${sol.nombre} ${sol.apellido_paterno}`,
                        detalle: `${sol.descripcion_detalle} - $${parseFloat(sol.monto).toFixed(2)}`,
                        fecha: new Date(sol.fecha_solicitud).toLocaleDateString('es-ES')
                    }));

                    // --- (El resto de tu código de cuentasAbiertasSql sigue aquí) ---
                    const cuentasAbiertasSql = `SELECT COUNT(c.id_cuenta) AS totalCuentas FROM Cuenta c JOIN Cliente cl ON c.id_cliente = cl.id_cliente WHERE cl.id_ejecutivo_asignado = ?`;
                    connection.query(cuentasAbiertasSql, [idEjecutivo], (err, cuentasRes) => {
                        connection.release(); // ¡Liberamos la conexión al final!
                        if (err) { 
                            console.error('Error cuentasAbiertasSql', err); 
                            return res.status(500).json({ message: 'Error contando cuentas de clientes', error: err }); 
                        }
                        dashboardData.estadisticas = {
                            cuentasAbiertas: cuentasRes[0].totalCuentas || 0,
                            clientesAtendidos: dashboardData.clientesAsignados.length
                        };
                        res.json(dashboardData);
                    });
                }); // Cierre de solicitudesSql
            });
        });
    });
});


// RUTA: CREAR SOLICITUD DE TARJETA (Datos reales del formulario)
app.post('/api/solicitar-tarjeta', (req, res) => {
    const { userId, tipoTarjeta, ingresosMensuales, tipoCuenta, historialCrediticio } = req.body;

    // 1. Buscar ID de Cliente
    db.query('SELECT id_cliente FROM Cliente WHERE id_usuario = ?', [userId], (err, result) => {
        if (err || result.length === 0) return res.status(500).json({ status: 'error', message: 'Cliente no encontrado' });

        const idCliente = result[0].id_cliente;

        // 2. Crear descripción detallada para el Ejecutivo
        let detalle = `Solicitud de Tarjeta ${tipoTarjeta}. `;
        if (ingresosMensuales) detalle += `Ingresos: $${ingresosMensuales}. `;
        if (tipoCuenta) detalle += `Cuenta: ${tipoCuenta}. `;
        if (historialCrediticio) detalle += `Historial: ${historialCrediticio}.`;

        const monto = ingresosMensuales ? ingresosMensuales : 0;

        // 3. Insertar
        const sql = `INSERT INTO Solicitud (id_cliente, tipo_solicitud, descripcion_detalle, monto, estado, fecha_solicitud) 
                     VALUES (?, ?, ?, ?, 'Pendiente', NOW())`;
        
        db.query(sql, [idCliente, `Tarjeta de ${tipoTarjeta}`, detalle, monto], (err2) => {
            if (err2) return res.status(500).json({ status: 'error', message: 'Error al guardar' });
            res.json({ status: 'success', message: 'Solicitud enviada al ejecutivo.' });
        });
    });
});

app.get('/api/beneficiarios/:idUsuario', (req, res) => {
  const idUsuario = Number(req.params.idUsuario);
  const sql = `
    SELECT id_beneficiario, nombre, numero_cuenta, banco, alias
    FROM Beneficiarios
    WHERE id_usuario = ?
    ORDER BY alias ASC
  `;
  db.query(sql, [idUsuario], (err, rows) => {
    if (err) {
      console.error('Beneficiarios GET error:', err);
      return res.status(500).json({ status: 'error', message: 'Error al obtener beneficiarios' });
    }
    res.json({ status: 'success', beneficiarios: rows });
  });
});

app.post('/api/beneficiarios', (req, res) => {
  let { idUsuario, nombre, numeroCuenta, banco, alias } = req.body;
  numeroCuenta = normalizeCuenta(numeroCuenta);
  nombre = (nombre||'').trim();
  alias  = (alias||'').trim();
  banco  = (banco||'').trim();

  if (!idUsuario || !nombre || !numeroCuenta || !banco || !alias) {
    return res.status(400).json({ status:'error', message:'Faltan campos obligatorios' });
  }

  db.query('SELECT 1 FROM Beneficiarios WHERE id_usuario=? AND numero_cuenta=? LIMIT 1',
    [idUsuario, numeroCuenta],
    (err, dup) => {
      if (err) return res.status(500).json({ status:'error', message:'Error al verificar beneficiario', detail: err.code });
      if (dup.length) return res.status(409).json({ status:'error', message:'Este beneficiario ya está registrado' });

      db.query(
        'INSERT INTO Beneficiarios (id_usuario, nombre, numero_cuenta, banco, alias) VALUES (?, ?, ?, ?, ?)',
        [idUsuario, nombre, numeroCuenta, banco, alias],
        (err, result) => {
          if (err) {
            console.error('INSERT beneficiario error:', err);
            return res.status(500).json({ status:'error', message:'Error al agregar beneficiario', detail: err.code });
          }
          res.status(201).json({ status:'success', message:'Beneficiario agregado exitosamente',
            beneficiario:{ id_beneficiario: result.insertId, nombre, numero_cuenta: numeroCuenta, banco, alias }
          });
        }
      );
    }
  );
});

app.get('/api/verificar-cuenta/:numeroCuenta', (req, res) => {
    const numeroCuenta = req.params.numeroCuenta;
    
    const sql = `
        SELECT 
            c.numero_cuenta,
            u.nombre,
            u.apellido_paterno,
            u.apellido_materno
        FROM Cuenta c
        JOIN Cliente cl ON c.id_cliente = cl.id_cliente
        JOIN Usuario u ON cl.id_usuario = u.id_usuario
        WHERE c.numero_cuenta = ?
    `;
    
    db.query(sql, [numeroCuenta], (err, results) => {
        if (err) {
            console.error('Error al verificar cuenta:', err);
            return res.status(500).json({ status: 'error', message: 'Error al verificar cuenta' });
        }
        
        if (results.length > 0) {
            const titular = results[0];
            res.json({
                status: 'success',
                existe: true,
                titular: `${titular.nombre} ${titular.apellido_paterno} ${titular.apellido_materno || ''}`.trim(),
                banco: 'InnovaBank'
            });
        } else {
            res.json({
                status: 'success',
                existe: false,
                mensaje: 'Cuenta no encontrada en InnovaBank'
            });
        }
    });
});

app.post('/api/transferencia', (req, res) => {
    const { idCuentaOrigen, numeroCuentaDestino, monto, comision, concepto, nombreBeneficiario, banco } = req.body;
  
    const M = parseFloat(monto);
    const C = parseFloat(comision);
    const total = +(M + C).toFixed(2);
    const interno = (banco || '').trim() === 'InnovaBank';
    const cuentaDestinoStr = String(numeroCuentaDestino).trim();
  
    db.getConnection((err, conn) => {
      if (err) return res.status(500).json({ status: 'error', message: 'Error de conexión' });
  
      // Helper para buscar/crear tipo de movimiento
      const ensureTipo = (desc, cb) => {
        conn.query('SELECT id_tipo_movimiento FROM Tipo_Movimiento WHERE descripcion=? LIMIT 1', [desc], (e, r) => {
          if (e) return cb(e);
          if (r.length) return cb(null, r[0].id_tipo_movimiento);
          conn.query('INSERT INTO Tipo_Movimiento (descripcion) VALUES (?)', [desc], (e2, r2) => e2 ? cb(e2) : cb(null, r2.insertId));
        });
      };
  
      conn.beginTransaction(e0 => {
        if (e0) { conn.release(); return res.status(500).json({ status: 'error', message: 'No se pudo iniciar transacción' }); }
  
        const rollback = (err) => {
          console.error("Rollback:", err);
          conn.rollback(() => { conn.release(); res.status(500).json({ status: 'error', message: 'Error en transacción' }); });
        };
  
        const rollbackMsg = (status, message) => {
          conn.rollback(() => { conn.release(); res.status(status).json({ status: 'error', message }); });
        };
  
        // Variables para el PDF
        let emailOrdenante, nombreOrdenante, numeroCuentaOrigen, saldoOrigen; 
  
        const commitOk = (idMovimiento) => {
          conn.commit(async (eC) => { 
            if (eC) return rollback(eC); 
            conn.release(); 
            
            try {
              // 1. Generar Datos PDF
              const datosPDF = {
                nombreOrdenante: nombreOrdenante,
                cuentaOrigen: numeroCuentaOrigen,
                nombreBeneficiario: nombreBeneficiario || 'N/A',
                numeroCuentaDestino: cuentaDestinoStr,
                banco: banco || 'Externo',
                monto: M,
                comision: C,
                concepto: concepto || 'Sin concepto'
              };
              
              // 2. Crear el Buffer del PDF
              const pdfBuffer = await generarComprobantePDF(datosPDF);
              
              // 3. Enviar Correo
              const asunto = `Comprobante de Transferencia (Folio: ${idMovimiento})`;
              const cuerpoHtml = `<h1>Transferencia Exitosa</h1><p>Hola <strong>${nombreOrdenante}</strong>, tu transferencia por $${M} fue exitosa.</p>`;
              
              // Envía al correo configurado en .env (Simulación) o a emailOrdenante si lo prefieres
              await enviarCorreoConAdjunto(process.env.EMAIL_USER, asunto, cuerpoHtml, pdfBuffer, `Comprobante_${idMovimiento}.pdf`);
  
              // 4. RESPUESTA AL FRONTEND (Incluye el PDF en Base64 para descargar)
              res.json({
                status: 'success',
                message: 'Transferencia realizada con éxito',
                idMovimiento: idMovimiento,
                saldoRestante: (saldoOrigen - total),
                fecha: new Date().toISOString(),
                pdfBase64: pdfBuffer.toString('base64') // <--- ESTO PERMITE LA DESCARGA EN ANGULAR
              });
  
            } catch (error) {
              console.error("Error en post-proceso (Email/PDF):", error);
              // Aunque falle el correo, la transferencia ya se hizo en BD, así que respondemos success warning
              res.json({ status: 'success', message: 'Transferencia exitosa (Error al enviar correo)', idMovimiento });
            }
          });
        };
  
        // --- LOGICA DE BD ---
  
        // 1) Obtener datos Origen
        const sqlDatosOrigen = `SELECT c.saldo, c.numero_cuenta, u.nombre, u.apellido_paterno, u.correo FROM Cuenta c JOIN Cliente cl ON c.id_cliente = cl.id_cliente JOIN Usuario u ON cl.id_usuario = u.id_usuario WHERE c.id_cuenta = ?`;
  
        conn.query(sqlDatosOrigen, [idCuentaOrigen], (e1, ro) => {
          if (e1) return rollback(e1);
          if (!ro.length) return rollbackMsg(404, 'Cuenta origen no encontrada');
  
          const datosOrigen = ro[0];
          saldoOrigen = parseFloat(datosOrigen.saldo || 0);
          if (saldoOrigen < total) return rollbackMsg(400, 'Saldo insuficiente');
  
          emailOrdenante = datosOrigen.correo;
          nombreOrdenante = `${datosOrigen.nombre} ${datosOrigen.apellido_paterno}`;
          numeroCuentaOrigen = datosOrigen.numero_cuenta;
  
          const continuar = (idCuentaDestino) => {
            // 2) Restar saldo a Jocelyn
            conn.query('UPDATE Cuenta SET saldo = saldo - ? WHERE id_cuenta=?', [total, idCuentaOrigen], (e2) => {
              if (e2) return rollback(e2);
              
              // 3) Registrar Movimiento Salida (NEGATIVO -M)
              ensureTipo('Transferencia Saliente', (e3, tipoSal) => {
                if (e3) return rollback(e3);
                const descOut = `Transferencia a ${interno ? 'InnovaBank' : banco} - ${nombreBeneficiario}`;
                
                // OJO: Guardamos -M para que sea un egreso
                conn.query('INSERT INTO Movimiento (id_cuenta,id_tipo_movimiento,monto,fecha_movimiento,descripcion) VALUES (?,?,?,NOW(),?)', 
                [idCuentaOrigen, tipoSal, -M, descOut], (e4, movOut) => {
                  if (e4) return rollback(e4);
  
                  // 4) Si es interna (a Carlos), sumar saldo
                  if (interno && idCuentaDestino) {
                    conn.query('UPDATE Cuenta SET saldo = saldo + ? WHERE id_cuenta=?', [M, idCuentaDestino], (e7) => {
                      if (e7) return rollback(e7);
  
                      // 5) Registrar Movimiento Entrada a Carlos (POSITIVO M)
                      ensureTipo('Transferencia Entrante', (e8, tipoEnt) => {
                        if (e8) return rollback(e8);
                        conn.query('INSERT INTO Movimiento (id_cuenta,id_tipo_movimiento,monto,fecha_movimiento,descripcion) VALUES (?,?,?,NOW(),?)', 
                        [idCuentaDestino, tipoEnt, M, `Recibido de ${nombreOrdenante}`], 
                        (e9) => e9 ? rollback(e9) : commitOk(movOut.insertId));
                      });
                    });
                  } else {
                    // Si es externa, terminamos aquí
                    commitOk(movOut.insertId);
                  }
                });
              });
            });
          };
  
          if (!interno) {
            continuar(null);
          } else {
            conn.query('SELECT id_cuenta FROM Cuenta WHERE numero_cuenta=?', [cuentaDestinoStr], (eD, rd) => {
              if (eD) return rollback(eD);
              if (!rd.length) return rollbackMsg(404, 'Cuenta destino InnovaBank no existe');
              continuar(rd[0].id_cuenta);
            });
          }
        });
      });
    });
  });

  app.post('/api/retiro', (req, res) => {
  const { idCuentaOrigen, metodo, monto, ubicacion, descripcion } = req.body || {};
  const M = parseFloat(monto || 0);
  if (!idCuentaOrigen || !metodo || !M || M <= 0) {
    return res.status(400).json({ status:'error', message:'Datos de retiro incompletos o inválidos' });
  }

  // Acepta 'atm' y 'branch' (o 'sucursal')
  const isATM = String(metodo).toLowerCase() === 'atm';
  const comision = isATM ? 10 : 0;
  const totalDebitado = +(M + comision).toFixed(2);

  db.getConnection((err, conn) => {
    if (err) return res.status(500).json({ status:'error', message:'Error de conexión' });

    conn.beginTransaction(e0 => {
      if (e0){ conn.release(); return res.status(500).json({ status:'error', message:'No se pudo iniciar transacción' }); }

      // 1) Bloquear cuenta origen y verificar saldo
      conn.query('SELECT id_cuenta, saldo FROM Cuenta WHERE id_cuenta=? FOR UPDATE',
        [idCuentaOrigen],
        (e1, rows) => {
          if (e1) return rollback(e1);
          if (!rows.length) return rollbackMsg(404,'Cuenta origen no encontrada');

          const saldo = parseFloat(rows[0].saldo||0);
          if (saldo < totalDebitado) return rollbackMsg(400,'Saldo insuficiente');

          // 2) Debitar saldo total
          conn.query('UPDATE Cuenta SET saldo = saldo - ? WHERE id_cuenta=?',
            [totalDebitado, idCuentaOrigen],
            (e2) => {
              if (e2) return rollback(e2);

              // 3) Insertar movimiento de retiro
              const etiqueta = isATM ? 'Retiro en Cajero' : 'Retiro en Sucursal';
              const descRetiro =
                `${etiqueta}${ubicacion ? ' - ' + ubicacion : ''}${descripcion ? ' - ' + descripcion : ''}`;

              ensureTipoMovimiento(conn, etiqueta, (e3, tipoRet) => {
                if (e3) return rollback(e3);

                conn.query(
                  'INSERT INTO Movimiento (id_cuenta, id_tipo_movimiento, monto, fecha_movimiento, descripcion) VALUES (?, ?, ?, NOW(), ?)',
                  [idCuentaOrigen, tipoRet, M, descRetiro],
                  (e4, movRetiro) => {
                    if (e4) return rollback(e4);

                    const terminar = () => {
                      conn.query('SELECT saldo FROM Cuenta WHERE id_cuenta=?',
                        [idCuentaOrigen],
                        (e5, r) => {
                          if (e5) return rollback(e5);
                          conn.commit(eC => {
                            if (eC) return rollback(eC);
                            conn.release();
                            return res.json({
                              status: 'success',
                              idMovimiento: movRetiro.insertId,
                              fecha: new Date().toISOString(),
                              saldoNuevo: parseFloat(r[0].saldo||0),
                              comision,
                              totalDebitado
                            });
                          });
                        });
                    };

                    // 4) Registrar comisión (si aplica)
                    if (comision > 0) {
                      ensureTipoMovimiento(conn, 'Comisión Retiro', (e6, tipoCom) => {
                        if (e6) return rollback(e6);
                        conn.query(
                          'INSERT INTO Movimiento (id_cuenta, id_tipo_movimiento, monto, fecha_movimiento, descripcion) VALUES (?, ?, ?, NOW(), ?)',
                          [idCuentaOrigen, tipoCom, comision, `Comisión ${etiqueta}`],
                          (e7) => e7 ? rollback(e7) : terminar()
                        );
                      });
                    } else {
                      terminar();
                    }
                  }
                );
              });
            });
        });

      function rollback(err){
        conn.rollback(()=>{ conn.release(); console.error('TX retiro rollback:', err); res.status(500).json({ status:'error', message:'Error procesando retiro' }); });
      }
      function rollbackMsg(code,msg){
        conn.rollback(()=>{ conn.release(); res.status(code).json({ status:'error', message: msg }); });
      }
    });
  });
});

app.get('/_routes', (req, res) => {
  const routes = [];
  app._router.stack.forEach((m) => {
    if (m.route && m.route.path) {
      const methods = Object.keys(m.route.methods).map(m=>m.toUpperCase()).join(',');
      routes.push(`${methods} ${m.route.path}`);
    }
  });
  res.json(routes);
});

function servicioHandler(req, res) {
  const { idCuentaOrigen, servicio, numeroReferencia, monto, concepto } = req.body || {};
  const M = parseFloat(monto || 0);
  if (!idCuentaOrigen || !servicio || !numeroReferencia || !M || M <= 0) {
    return res.status(400).json({ status:'error', message:'Datos de servicio incompletos o inválidos' });
  }

  // Comisión fija (lado servidor)
  const comision = 5;
  const totalDebitado = +(M + comision).toFixed(2);

  db.getConnection((err, conn) => {
    if (err) return res.status(500).json({ status:'error', message:'Error de conexión' });

    conn.beginTransaction(e0 => {
      if (e0){ conn.release(); return res.status(500).json({ status:'error', message:'No se pudo iniciar transacción' }); }

      conn.query('SELECT id_cuenta, saldo FROM Cuenta WHERE id_cuenta=? FOR UPDATE',
        [idCuentaOrigen],
        (e1, rows) => {
          if (e1) return rollback(e1);
          if (!rows.length) return rollbackMsg(404, 'Cuenta origen no encontrada');

          const saldo = parseFloat(rows[0].saldo || 0);
          if (saldo < totalDebitado) return rollbackMsg(400, 'Saldo insuficiente para el pago');

          // Descontar saldo total (monto + comisión)
          conn.query('UPDATE Cuenta SET saldo = saldo - ? WHERE id_cuenta=?',
            [totalDebitado, idCuentaOrigen],
            (e2) => {
              if (e2) return rollback(e2);

              const etiquetaPago = 'Pago de Servicio';
              const descPago =
                `${etiquetaPago}: ${servicio} - Ref: ${numeroReferencia}` +
                (concepto ? ` - ${concepto}` : '');

              ensureTipoMovimiento(conn, etiquetaPago, (e3, tipoPago) => {
                if (e3) return rollback(e3);

                conn.query(
                  'INSERT INTO Movimiento (id_cuenta, id_tipo_movimiento, monto, fecha_movimiento, descripcion) VALUES (?, ?, ?, NOW(), ?)',
                  [idCuentaOrigen, tipoPago, M, descPago],
                  (e4, movPago) => {
                    if (e4) return rollback(e4);

                    const continuar = () => {
                      conn.query('SELECT saldo FROM Cuenta WHERE id_cuenta=?',
                        [idCuentaOrigen],
                        (e5, r) => {
                          if (e5) return rollback(e5);
                          conn.commit(eC => {
                            if (eC) return rollback(eC);
                            conn.release();
                            res.json({
                              status: 'success',
                              idMovimiento: movPago.insertId,
                              fecha: new Date().toISOString(),
                              saldoNuevo: parseFloat(r[0].saldo || 0),
                              comision,
                              totalDebitado
                            });
                          });
                        });
                    };

                    // Registrar comisión aparte
                    ensureTipoMovimiento(conn, 'Comisión Pago Servicio', (e6, tipoCom) => {
                      if (e6) return rollback(e6);
                      conn.query(
                        'INSERT INTO Movimiento (id_cuenta, id_tipo_movimiento, monto, fecha_movimiento, descripcion) VALUES (?, ?, ?, NOW(), ?)',
                        [idCuentaOrigen, tipoCom, comision, `Comisión por ${etiquetaPago}: ${servicio}`],
                        (e7) => e7 ? rollback(e7) : continuar()
                      );
                    });
                  }
                );
              });
            });
        });

      function rollback(err){
        conn.rollback(()=>{ conn.release(); console.error('TX servicio rollback:', err); res.status(500).json({ status:'error', message:'Error procesando pago de servicio' }); });
      }
      function rollbackMsg(code,msg){
        conn.rollback(()=>{ conn.release(); res.status(code).json({ status:'error', message: msg }); });
      }
    });
  });
}

app.post('/api/servicio', (req, res) => {
  const { idCuentaOrigen, servicio, numeroReferencia, monto, concepto } = req.body || {};
  const M = parseFloat(monto || 0);

  if (!idCuentaOrigen || !servicio || !numeroReferencia || !M || M <= 0) {
    return res.status(400).json({ status: 'error', message: 'Datos de pago incompletos o inválidos' });
  }

  // Comisión fija de pago de servicios (ajústala si lo deseas)
  const comision = 5.00;
  const totalDebitado = +(M + comision).toFixed(2);

  db.getConnection((err, conn) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Error de conexión' });

    conn.beginTransaction(e0 => {
      if (e0) { conn.release(); return res.status(500).json({ status: 'error', message: 'No se pudo iniciar transacción' }); }

      // 1) Verifica saldo y bloquea la cuenta origen
      conn.query(
        'SELECT id_cuenta, saldo, numero_cuenta FROM Cuenta WHERE id_cuenta=? FOR UPDATE',
        [idCuentaOrigen],
        (e1, rows) => {
          if (e1) return rollback(e1);
          if (!rows.length) return rollbackMsg(404, 'Cuenta origen no encontrada');

          const saldo = parseFloat(rows[0].saldo || 0);
          if (saldo < totalDebitado) {
            return rollbackMsg(400, `Saldo insuficiente. Requiere $${totalDebitado.toFixed(2)} y tienes $${saldo.toFixed(2)}`);
          }

          // 2) Debita total (monto + comisión)
          conn.query(
            'UPDATE Cuenta SET saldo = saldo - ? WHERE id_cuenta=?',
            [totalDebitado, idCuentaOrigen],
            (e2) => {
              if (e2) return rollback(e2);

              // 3) Inserta movimiento de pago de servicio
              ensureTipoMovimiento(conn, 'Pago de Servicio', (e3, tipoPago) => {
                if (e3) return rollback(e3);

                const descPago = `Pago ${servicio} - Ref: ${numeroReferencia}${concepto ? ' - ' + concepto : ''}`;
                conn.query(
                  'INSERT INTO Movimiento (id_cuenta, id_tipo_movimiento, monto, fecha_movimiento, descripcion) VALUES (?, ?, ?, NOW(), ?)',
                  [idCuentaOrigen, tipoPago, M, descPago],
                  (e4, movPago) => {
                    if (e4) return rollback(e4);

                    // 4) Inserta movimiento de comisión
                    ensureTipoMovimiento(conn, 'Comisión Servicio', (e5, tipoCom) => {
                      if (e5) return rollback(e5);

                      const descCom = `Comisión pago ${servicio} - Ref: ${numeroReferencia}`;
                      conn.query(
                        'INSERT INTO Movimiento (id_cuenta, id_tipo_movimiento, monto, fecha_movimiento, descripcion) VALUES (?, ?, ?, NOW(), ?)',
                        [idCuentaOrigen, tipoCom, comision, descCom],
                        (e6) => {
                          if (e6) return rollback(e6);

                          // 5) Lee saldo final y confirma
                          conn.query('SELECT saldo FROM Cuenta WHERE id_cuenta=?', [idCuentaOrigen], (e7, r) => {
                            if (e7) return rollback(e7);

                            conn.commit(e8 => {
                              if (e8) return rollback(e8);
                              conn.release();
                              return res.json({
                                status: 'success',
                                idMovimiento: movPago.insertId, // folio del pago (no de la comisión)
                                fecha: new Date().toISOString(),
                                saldoNuevo: parseFloat(r[0].saldo || 0),
                                comision,
                                totalDebitado
                              });
                            });
                          });
                        }
                      );
                    });
                  }
                );
              });
            }
          );
        }
      );

      // Helpers de la transacción
      function rollback(err) {
        conn.rollback(() => {
          conn.release();
          console.error('TX servicio rollback:', err);
          res.status(500).json({ status: 'error', message: 'Error procesando pago de servicio' });
        });
      }
      function rollbackMsg(code, msg) {
        conn.rollback(() => { conn.release(); res.status(code).json({ status: 'error', message: msg }); });
      }
    });
  });
});

app.post('/api/servicios', servicioHandler);

app.post('/api/deposito', (req, res) => {
  const { idCuentaDestino, metodo, monto, referencia, descripcion } = req.body;
  
  console.log('📥 Depósito recibido:', { idCuentaDestino, metodo, monto });
  
  const M = parseFloat(monto || 0);

  if (!idCuentaDestino || !metodo || !M || M <= 0) {
    return res.status(400).json({ status: 'error', message: 'Datos incompletos' });
  }

  let comision = 0;
  if (metodo === 'cash') comision = Math.max(M * 0.01, 10);
  else if (metodo === 'check') comision = 25;

  const neto = +(M - comision).toFixed(2);

  if (neto <= 0) {
    return res.status(400).json({ 
      status: 'error', 
      message: `Monto insuficiente para cubrir comisión de $${comision.toFixed(2)}` 
    });
  }

  db.getConnection((err, conn) => {
    if (err) {
      console.error('❌ Error conexión:', err);
      return res.status(500).json({ status: 'error', message: 'Error de conexión' });
    }

    conn.beginTransaction(e => {
      if (e) {
        conn.release();
        return res.status(500).json({ status: 'error', message: 'Error transacción' });
      }

      conn.query('SELECT saldo FROM Cuenta WHERE id_cuenta = ?', [idCuentaDestino], (e1, rows) => {
        if (e1 || !rows.length) {
          return conn.rollback(() => {
            conn.release();
            res.status(404).json({ status: 'error', message: 'Cuenta no encontrada' });
          });
        }

        conn.query('UPDATE Cuenta SET saldo = saldo + ? WHERE id_cuenta = ?', [neto, idCuentaDestino], (e2) => {
          if (e2) {
            return conn.rollback(() => {
              conn.release();
              res.status(500).json({ status: 'error', message: 'Error actualizar saldo' });
            });
          }

          const tipoDesc = metodo === 'bank' ? 'Depósito - Transferencia Bancaria' :
                           metodo === 'cash' ? 'Depósito - Efectivo' : 'Depósito - Cheque';

          ensureTipoMovimiento(conn, tipoDesc, (e3, tipoId) => {
            if (e3) {
              return conn.rollback(() => {
                conn.release();
                res.status(500).json({ status: 'error', message: 'Error tipo movimiento' });
              });
            }

            const desc = `${tipoDesc}${referencia ? ' - Ref: ' + referencia : ''}${descripcion ? ' - ' + descripcion : ''}`;
            
            conn.query(
              'INSERT INTO Movimiento (id_cuenta, id_tipo_movimiento, monto, fecha_movimiento, descripcion) VALUES (?, ?, ?, NOW(), ?)',
              [idCuentaDestino, tipoId, M, desc],
              (e4, movResult) => {
                if (e4) {
                  return conn.rollback(() => {
                    conn.release();
                    res.status(500).json({ status: 'error', message: 'Error registrar movimiento' });
                  });
                }

                conn.query('SELECT saldo FROM Cuenta WHERE id_cuenta = ?', [idCuentaDestino], (e5, saldoRows) => {
                  if (e5) {
                    return conn.rollback(() => {
                      conn.release();
                      res.status(500).json({ status: 'error', message: 'Error leer saldo' });
                    });
                  }

                  conn.commit(eC => {
                    if (eC) {
                      return conn.rollback(() => {
                        conn.release();
                        res.status(500).json({ status: 'error', message: 'Error confirmar' });
                      });
                    }

                    conn.release();
                    console.log('✅ Depósito exitoso');

                    res.json({
                      status: 'success',
                      idMovimiento: movResult.insertId,
                      fecha: new Date().toISOString(),
                      saldoNuevo: parseFloat(saldoRows[0].saldo || 0),
                      referencia,
                      comision,
                      neto
                    });
                  });
                });
              }
            );
          });
        });
      });
    });
  });
});

app.post('/api/comprobante', (req, res) => {
  const { folio, fecha, origen, destino, monto, comision, total, concepto } = req.body;

  try {
    const doc = new PDFDocument({ size: 'Letter', margin: 50 });

    // Configurar la respuesta para que se descargue el PDF
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=comprobante_${folio}.pdf`);

    // Pipe el PDF directamente a la respuesta
    doc.pipe(res);

    // --- Contenido del PDF ---
    doc.fontSize(20).text('Comprobante', { align: 'center' });
    doc.moveDown(2);

    doc.fontSize(12).text(`Fecha: ${new Date(fecha).toLocaleString('es-MX')}`);
    doc.text(`Folio (ID Movimiento): ${folio}`);
    doc.text('Banco: InnovaBank');
    doc.moveDown();
    
    doc.font('Helvetica-Bold').text('Ordenante');
    doc.font('Helvetica').text(`Cuenta: ${origen?.numero_cuenta || 'N/A'}`);
    doc.moveDown();

    doc.font('Helvetica-Bold').text('Beneficiario');
    doc.font('Helvetica').text(`Nombre: ${destino?.nombre || 'N/A'}`);
    doc.text(`Cuenta: ${destino?.numero_cuenta || 'N/A'}`);
    doc.text(`Banco: ${destino?.banco || 'N/A'}`);
    doc.moveDown();

    doc.font('Helvetica-Bold').text('Detalle de la Operación');
    doc.font('Helvetica').text(`Concepto: ${concepto || 'Sin concepto'}`);
    doc.text(`Monto: $${Number(monto).toFixed(2)} MXN`);
    doc.text(`Comisión: $${Number(comision).toFixed(2)} MXN`);
    doc.moveDown();

    doc.fontSize(14).font('Helvetica-Bold').text(`Total: $${Number(total).toFixed(2)} MXN`, { align: 'right' });
    doc.moveDown(2);
    doc.fontSize(10).text('Operación realizada exitosamente.', { align: 'center' });
    // --- Fin del PDF ---

    doc.end();

  } catch (pdfError) {
    console.error("Error al generar PDF de comprobante:", pdfError);
    res.status(500).send("Error al generar el PDF");
  }
});

// =================================================================
// ==      RUTAS DE RECUPERACIÓN DE CONTRASEÑA (MODO PRUEBA)      ==
// =================================================================

// 1. SOLICITAR CÓDIGO
app.post('/api/forgot-password', (req, res) => {
    const { email } = req.body;
    
    // Verificar si el usuario existe en la BD
    db.query('SELECT * FROM Usuario WHERE correo = ?', [email], (err, users) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Error en servidor' });
        if (users.length === 0) return res.status(404).json({ status: 'error', message: 'Este correo no está registrado en InnovaBank.' });

        // Generar código de 6 dígitos
        const code = Math.floor(100000 + Math.random() * 900000).toString();

        // Guardar código en BD
        db.query('INSERT INTO Password_Resets (email, token) VALUES (?, ?)', [email, code], async (err2) => {
            if (err2) return res.status(500).json({ status: 'error', message: 'Error al generar código' });

            // Enviar Correo (MODIFICADO PARA PRUEBAS)
            // Se envía a TU correo real (del .env) para que puedas ver el código
            const mailOptions = {
                from: `"Soporte InnovaBank" <${process.env.EMAIL_USER}>`,
                to: process.env.EMAIL_USER, // <--- AQUÍ LLEGA EL CORREO A TI
                subject: `Código de Recuperación (Para: ${email})`,
                html: `
                    <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
                        <h1 style="color: #5b9bd5;">InnovaBank - Seguridad</h1>
                        <p>El usuario <strong>${email}</strong> solicitó recuperar su contraseña.</p>
                        <p>Como es un entorno de pruebas, te enviamos el código a ti:</p>
                        <div style="background: #f4f4f4; padding: 15px; text-align: center; border-radius: 5px;">
                            <h2 style="color: #4a80b0; letter-spacing: 5px; margin: 0;">${code}</h2>
                        </div>
                        <p style="font-size: 12px; color: #777; margin-top: 20px;">Usa este código en la pantalla de "Verificar Código".</p>
                    </div>
                `
            };

            try {
                await transporter.sendMail(mailOptions);
                res.json({ status: 'success', message: 'Código enviado (Revisa tu correo de administrador).' });
            } catch (error) {
                console.error("Error email:", error);
                res.status(500).json({ status: 'error', message: 'No se pudo enviar el correo.' });
            }
        });
    });
});

// 2. VERIFICAR CÓDIGO
app.post('/api/verify-code', (req, res) => {
    const { email, code } = req.body;
    // Buscamos el código más reciente
    const sql = 'SELECT * FROM Password_Resets WHERE email = ? AND token = ? ORDER BY created_at DESC LIMIT 1';
    
    db.query(sql, [email, code], (err, results) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Error interno' });
        
        if (results.length > 0) {
            res.json({ status: 'success', message: 'Código correcto' });
        } else {
            res.status(400).json({ status: 'error', message: 'Código incorrecto o expirado' });
        }
    });
});

// 3. CAMBIAR CONTRASEÑA
app.post('/api/reset-password', (req, res) => {
    const { email, code, newPassword } = req.body;

    // Verificar código una vez más por seguridad
    const sqlVerify = 'SELECT * FROM Password_Resets WHERE email = ? AND token = ? ORDER BY created_at DESC LIMIT 1';
    
    db.query(sqlVerify, [email, code], (err, results) => {
        if (err || results.length === 0) {
            return res.status(400).json({ status: 'error', message: 'Código inválido.' });
        }

        // Encriptar nueva contraseña
        bcrypt.hash(newPassword, saltRounds, (errHash, hashedPassword) => {
            if (errHash) return res.status(500).json({ status: 'error', message: 'Error al encriptar' });

            // Actualizar usuario
            const sqlUpdate = 'UPDATE Usuario SET contraseña = ? WHERE correo = ?';
            // NOTA: Asegúrate que tu columna en BD se llame 'contraseña' (con ñ) como acordamos.
            
            db.query(sqlUpdate, [hashedPassword, email], (errUpdate) => {
                if (errUpdate) return res.status(500).json({ status: 'error', message: 'Error al actualizar contraseña' });

                // Limpieza: Borrar códigos usados
                db.query('DELETE FROM Password_Resets WHERE email = ?', [email]);
                
                res.json({ status: 'success', message: 'Contraseña actualizada exitosamente' });
            });
        });
    });
});
// ==========================================
// RUTA DASHBOARD EJECUTIVO
// ==========================================
app.get('/api/dashboard/ejecutivo/:id', (req, res) => {
    const idEjecutivo = req.params.id;

    // 1. Buscar datos del Ejecutivo
    const sqlEjecutivo = "SELECT id_usuario, nombre, apellido_paterno, correo FROM Usuario WHERE id_usuario = ?";

    db.query(sqlEjecutivo, [idEjecutivo], (err, resEjecutivo) => {
        if (err) return res.status(500).json({ error: 'Error BD Ejecutivo' });
        if (resEjecutivo.length === 0) return res.status(404).json({ error: 'Ejecutivo no encontrado' });

        // 2. Buscar Clientes asignados a este Ejecutivo
        // (Unimos tabla Cliente con Usuario para sacar el nombre)
        const sqlClientes = `
            SELECT u.nombre, u.apellido_paterno, u.correo, c.telefono 
            FROM Cliente c
            JOIN Usuario u ON c.id_usuario = u.id_usuario
            WHERE c.id_ejecutivo_asignado = ?`;

        db.query(sqlClientes, [idEjecutivo], (err2, resClientes) => {
            if (err2) return res.status(500).json({ error: 'Error BD Clientes' });

            // 3. Buscar Solicitudes pendientes de esos clientes
            // (Unimos Solicitud -> Cliente -> Usuario para saber quién la pide)
            const sqlSolicitudes = `
                SELECT s.id_solicitud, s.tipo_solicitud, s.monto, s.descripcion_detalle, 
                       u.nombre AS nombre_cliente, u.apellido_paterno
                FROM Solicitud s
                JOIN Cliente c ON s.id_cliente = c.id_cliente
                JOIN Usuario u ON c.id_usuario = u.id_usuario
                WHERE c.id_ejecutivo_asignado = ? AND s.estado = 'Pendiente'`;

            db.query(sqlSolicitudes, [idEjecutivo], (err3, resSolicitudes) => {
                if (err3) return res.status(500).json({ error: 'Error BD Solicitudes' });

                // Enviamos todo el paquete junto
                res.json({
                    ejecutivo: resEjecutivo[0],
                    clientes: resClientes,
                    solicitudes: resSolicitudes
                });
            });
        });
    });
});

app.listen(port, () => {
    console.log(`Servidor API de InnovaBank corriendo en http://localhost:${port}`);
});