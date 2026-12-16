// ============================================================
// Soporte Cyclops — Apps Script v4.7
// ============================================================
// CHANGELOG v4.7 (16/12/2026):
// [ADD] admin_accesos (GET) y admin_guardar_accesos (POST), sólo admin:
//       las tarjetas de "Accesos rápidos" del panel se guardan en la hoja
//       "Accesos". Ver leerAccesos_ más abajo.
// ------------------------------------------------------------
// CHANGELOG v4.6 (16/12/2026, seguridad):
// Origen: revisión de seguridad del 16/12 (informe en C:\Webs\
// INFORME-WAKARIS-2026-12-16.md, última sección). Varias acciones respondían
// sin credencial y exponían o dejaban modificar datos de clientes.
// [SEC]    verificar_acceso usa el email del ID token de Google
//          (verificarToken_), no el que llega por parámetro
// [DEL]    diags_por_email, buscar_diag y update_perfil: sólo los usaba
//          cliente.html (portal viejo, roto y sin enlaces), que se borró
// [SEC]    registro_cliente: sólo crea clientes nuevos, no pisa existentes
// [SEC]    Alta de diagnóstico: límite global por hora y 3 correos por día
//          por destinatario
// [SEC]    Errores internos ya no se devuelven al navegador
// [DEL]    Acciones sin uso get_all_diags y ultimo_num (+ obtenerUltimoNumDia)
// [DEL]    Funciones test* (testPDF y testDocumentos escribían datos reales
//          en Drive y en la hoja Documentos cada vez que se corrían)
// PUBLICAR: pegar este archivo en el editor de Apps Script y crear una nueva
// versión en Implementar > Gestionar implementaciones, en LAS DOS
// implementaciones (AKfycbzl… la usan admin y chatbot; AKfycbwY… login,
// portal y blog). Si se crea una implementación nueva cambia la URL.
// ------------------------------------------------------------
// CHANGELOG v4.5:
// [ADD]    registro_cliente: formulario público de inscripción (login.html)
//          — obligatorios nombre/telefono/email, resto opcional
// ------------------------------------------------------------
// CHANGELOG v4.4:
// [ADD]    admin_actualizar_documento: editar documento existente sin consumir número nuevo
// [ADD]    admin_eliminar_documento: borrar documento por número
// [ADD]    listar_documentos: listado completo o filtrado por cliente (multi-dispositivo)
// [ADD]    listar_clientes_completo: datos completos de Clientes (nombre/tel/dirección) para autocompletar Documentos
// ------------------------------------------------------------
// CHANGELOG v4.3:
// [ADD]    Módulo Documentos: Presupuestos / Hojas de Trabajo / Remitos
// [ADD]    obtenerSiguienteNumeroDoc: numeración correlativa ddmmyyyy-NNN por tipo+día (sheet "Correlativos")
// [ADD]    admin_guardar_documento: persiste el documento generado (sheet "Documentos")
// [ADD]    doGet: nuevo action "siguiente_numero_doc"
// [ADD]    doPost: nuevo actionAdmin "guardar_documento"
// ------------------------------------------------------------
// CHANGELOG v4.2:
// [MERGE]  Integración completa de v4.0 (producción) + v4.1 (fixes)
// [KEEP]   v4.1: mapearFila incluye rowIndex real (base-0)
// [KEEP]   v4.1: admin_editar_diag busca por diagNum (robusto), rowIndex como fallback
// [KEEP]   v4.1: columnas nuevas creadas automáticamente (asegurarColumnasDiag)
// [KEEP]   v4.1: obtenerTodosLosDiags sin .reverse() (el frontend ordena)
// [KEEP]   v4.1: Citas: fecha/hora serializadas como string (fix bug "1899")
// [KEEP]   v4.1: actualizarEstadoDiag usa colMap (robusto)
// [KEEP]   v4.1: guardarDiagnostico usa colMap (robusto)
// [RESTORE] enviarEmailCliente: HTML completo con resumen y adjunto (de v4.0)
// [KEEP]   Todo el resto de v4.0 intacto
// ============================================================

// ── CONSTANTES ───────────────────────────────────────────────
var SHEET_DIAG      = "Diagnósticos";
var SHEET_CONTADOR  = "Contador";
var SHEET_CLIENTES  = "Clientes";
var DRIVE_FOLDER_ID = "1hLqetC34UwXc2kKh4YWqxLnutN2iSW4Y";

var ADMIN_EMAILS = [
  "soportecyclops@gmail.com",
  "contacto@soportecyclops.com.ar",
  "juan@soportecyclops.com.ar",
  "juanpabloalza@gmail.com"
];

var SHEET_CITAS    = "Citas";
var SHEET_LLAMADOS = "Llamados";

// v4.0 Accesos
var ACCESOS_SHEET_ID  = "125xvw4FWXPxc709XKqyUo9jZyNHxBGRins0jOS4TQGA";
var SHEET_ACCESOS_CLI = "Clientes";
var SHEET_ACCESOS_ADM = "Administradores";
var AUTO_REGISTRO     = true;

// v4.3 Documentos (Presupuestos / Hojas de Trabajo / Remitos)
var SHEET_DOCUMENTOS   = "Documentos";
var SHEET_CORRELATIVOS = "Correlativos";

// Columnas requeridas en el sheet de Diagnósticos
// Si no existen, se crean automáticamente al guardar.
var REQUIRED_COLS = [
  "Nº Diagnóstico", "Fecha", "Nombre", "Email",
  "Servicio", "Síntoma / Equipo", "Resumen",
  "Severidad", "Risk Warning", "PDF", "Pasos", "Estado",
  "Leido por", "Fecha lectura", "Técnico", "Presupuesto", "Notas Admin",
  "Categoria", "Canal"
];

// ── Helper: asegurar que el sheet tenga todas las columnas ───
function asegurarColumnasDiag() {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_DIAG);
  if (!hoja) return;

  var cab      = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
  var faltantes = REQUIRED_COLS.filter(function(c){ return cab.indexOf(c) < 0; });
  if (faltantes.length === 0) return;

  var lastCol = hoja.getLastColumn();
  faltantes.forEach(function(col) {
    lastCol++;
    hoja.getRange(1, lastCol).setValue(col).setFontWeight("bold");
  });
  Logger.log("Columnas agregadas: " + faltantes.join(", "));
}

// ── Helpers para planilla de Accesos ─────────────────────────
function getAccesosSpreadsheet() {
  return SpreadsheetApp.openById(ACCESOS_SHEET_ID);
}

function getHojaAccesos(tipo) {
  var ss        = getAccesosSpreadsheet();
  var sheetName = (tipo === 'admin') ? SHEET_ACCESOS_ADM : SHEET_ACCESOS_CLI;
  var hoja      = ss.getSheetByName(sheetName);
  if (!hoja) {
    hoja = ss.insertSheet(sheetName);
    hoja.appendRow(["usuario", "email"]);
    hoja.getRange(1,1,1,2).setFontWeight("bold").setBackground("#1a3a5c").setFontColor("white");
  }
  return hoja;
}

function buscarEnAccesos(tipo, email) {
  var hoja       = getHojaAccesos(tipo);
  var datos      = hoja.getDataRange().getValues();
  var emailLower = String(email).toLowerCase().trim();
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][1] || "").toLowerCase().trim() === emailLower) {
      return { encontrado: true, rowIndex: i - 1, nombre: String(datos[i][0] || "") };
    }
  }
  return { encontrado: false };
}

function listarAccesos(tipo) {
  var hoja  = getHojaAccesos(tipo);
  var datos = hoja.getDataRange().getValues();
  var res   = [];
  for (var i = 1; i < datos.length; i++) {
    if (datos[i][0] || datos[i][1]) {
      res.push({ rowIndex: i - 1, nombre: String(datos[i][0] || ""), email: String(datos[i][1] || "") });
    }
  }
  return res;
}

// ── doPost ────────────────────────────────────────────────────
function doPost(e) {
  try {
    // portalPost_/portalGet_ (portal de clientes, preguntas del blog) están en
    // otro archivo del proyecto de Apps Script que NO está en este repo.
    // v4.6: se comprueba que existan antes de llamarlas. Si alguien pega este
    // archivo en un proyecto sin ese otro archivo, falla sólo el portal y no
    // todo el script (admin, chatbot y login seguirían andando).
    var _q = (typeof portalPost_ === "function") ? portalPost_(e) : null; if (_q) return _q;

    var raw     = e.parameter.payload || (e.postData && e.postData.contents) || "{}";
    var payload = JSON.parse(raw);

    // v4.6: "update_perfil" se quitó (ver el comentario en doGet). Si llega
    // un pedido con ese action_type cae en el alta de diagnóstico de abajo,
    // que tiene límite de pedidos; por eso se rechaza acá explícitamente.
    if (payload.action_type === "update_perfil") {
      return jsonResponse({ ok: false, error: "accion_retirada" });
    }

    if (payload.action_type === "update_estado") {
      var _rechazo = exigirAdmin_({ credential: payload.credential || e.parameter.credential });
      if (_rechazo) return _rechazo;
      actualizarEstadoDiag(payload.diagNum, payload.estado, ADMIN_VERIFICADO_);
      return jsonResponse({ ok: true });
    }

    var actionAdmin = e.parameter.action || "";

    // SEC: todas las escrituras de administración exigen credential de admin
    // (registro_cliente es el alta pública desde el portal y queda afuera).
    var ACCIONES_ADMIN_POST = {
      admin_editar_diag: 1, admin_nuevo_diag: 1, admin_nueva_cita: 1,
      admin_editar_cita: 1, admin_nuevo_llamado: 1, nuevo_usuario: 1,
      editar_usuario: 1, eliminar_usuario: 1, guardar_documento: 1,
      actualizar_documento: 1, eliminar_documento: 1,
      admin_guardar_accesos: 1
    };
    if (ACCIONES_ADMIN_POST.hasOwnProperty(actionAdmin)) {
      var _rechazoP = exigirAdmin_(e.parameter);
      if (_rechazoP) return _rechazoP;
    }

    if (actionAdmin === "admin_editar_diag")   return admin_editar_diag(e.parameter);
    if (actionAdmin === "admin_nuevo_diag")    return admin_nuevo_diag_manual(e.parameter);
    if (actionAdmin === "admin_nueva_cita")    return admin_nueva_cita(e.parameter);
    if (actionAdmin === "admin_editar_cita")   return admin_editar_cita(e.parameter);
    if (actionAdmin === "admin_nuevo_llamado") return admin_nuevo_llamado(e.parameter);
    if (actionAdmin === "nuevo_usuario")       return accion_nuevo_usuario(e.parameter);
    if (actionAdmin === "editar_usuario")      return accion_editar_usuario(e.parameter);
    if (actionAdmin === "eliminar_usuario")    return accion_eliminar_usuario(e.parameter);
    if (actionAdmin === "guardar_documento")   return admin_guardar_documento(e.parameter);
    if (actionAdmin === "actualizar_documento") return admin_actualizar_documento(e.parameter);
    if (actionAdmin === "eliminar_documento")   return admin_eliminar_documento(e.parameter);
    if (actionAdmin === "admin_guardar_accesos") return admin_guardar_accesos_(e.parameter);
    if (actionAdmin === "registro_cliente")     return registro_cliente(e.parameter);

    // Guardar diagnóstico nuevo desde chatbot. Tiene que ser público (lo usa
    // cualquier visitante sin cuenta), así que no se puede pedir credencial.
    // Riesgo que se cubre: cada alta crea un PDF en Drive y manda un correo
    // con adjunto desde la cuenta de Google al email que escriba el visitante.
    // Sin límite, un script podía usar la cuenta para mandar spam (y que
    // Gmail la bloquee: el tope de una cuenta personal es ~100 correos/día).
    //
    // 60 altas por hora en total: el uso real es de unas pocas por día, así
    // que 60 no lo toca nunca y corta un abuso antes de llegar al tope de
    // Gmail. Se eligió un tope global y no por IP porque Apps Script no
    // expone la IP del visitante.
    if (!dentroDelLimite_("diag_global", 60, 3600)) {
      return jsonResponse({ ok: false, error: "demasiados_pedidos" });
    }
    // Antes se aceptaba cualquier texto (incluido "No provisto"); ahora sólo
    // un email con forma de email, el resto se trata como "sin email".
    var emailDiag = String(payload.email || "").toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDiag)) emailDiag = "";
    // Como mucho 3 correos por día a una misma dirección. Pasado el tope el
    // diagnóstico se guarda igual (el cliente real no pierde nada: lo ve en
    // pantalla y le llega al técnico); sólo no se le reenvía el PDF. Se
    // prefirió esto a rechazar el alta para no romperle el chatbot a alguien
    // que prueba varias veces.
    var puedeEnviarMail = emailDiag && dentroDelLimite_("mail_" + emailDiag, 3, 86400);

    payload = limpiarDiagPublico_(payload);

    var diagNum = generarDiagNumServidor();
    payload.diagNum = diagNum;

    var pdfUrl  = "";
    var pdfBlob = null;
    try {
      var resultado = generarPDFBlob(payload);
      pdfBlob = resultado.blob;
      pdfUrl  = resultado.url;
    } catch (pdfErr) { Logger.log("PDF error: " + pdfErr.toString()); }

    payload.pdf_url = pdfUrl;
    guardarDiagnostico(payload);

    if (emailDiag) {
      actualizarCliente(payload);
      if (AUTO_REGISTRO) {
        var busq = buscarEnAccesos('cliente', emailDiag);
        if (!busq.encontrado) getHojaAccesos('cliente').appendRow([payload.nombre || "", emailDiag]);
      }
      if (pdfBlob && puedeEnviarMail) {
        try { enviarEmailCliente(payload, pdfBlob); } catch (mailErr) { Logger.log("Email error: " + mailErr.toString()); }
      }
    }

    return jsonResponse({ ok: true, diagNum: diagNum, pdfUrl: pdfUrl });

  } catch (err) {
    // El detalle queda en el registro de ejecuciones de Apps Script. Al
    // navegador va un código genérico: el texto del error podía mostrar
    // nombres de hojas, columnas o rutas internas.
    Logger.log("doPost error: " + err.toString());
    return jsonResponse({ ok: false, error: "error_interno" });
  }
}

// ── doGet ─────────────────────────────────────────────────────
function doGet(e) {
  // Ver el comentario de portalPost_ en doPost.
  var _p = (typeof portalGet_ === "function") ? portalGet_(e) : null; if (_p) return _p;

  var action = e && e.parameter && e.parameter.action;

  // SEC: lecturas de administración exigen credential de admin
  var ACCIONES_ADMIN_GET = {
    admin_todos_diags: 1, admin_todas_citas: 1, admin_llamados: 1,
    get_clientes_autorizados: 1, get_admins: 1, siguiente_numero_doc: 1,
    listar_documentos: 1, listar_clientes_completo: 1,
    admin_accesos: 1
  };
  if (action && ACCIONES_ADMIN_GET.hasOwnProperty(action)) {
    var _rechazoG = exigirAdmin_(e.parameter);
    if (_rechazoG) return _rechazoG;
  }

  // v4.6: se quitaron "diags_por_email" y "buscar_diag" (y "update_perfil" en
  // doPost). Los usaba sólo cliente.html, el portal viejo, que ya nadie
  // enlazaba y que además no funcionaba (dos mostrarPortal en el mismo
  // <script> se llamaban a sí mismas). Respondían sin pedir credencial:
  // con el email de un cliente se leían todos sus diagnósticos o se
  // cambiaban su teléfono y dirección. Se eligió borrarlas y no protegerlas
  // porque una acción sin uso es superficie de ataque sin beneficio. El
  // portal actual (cliente_panel.html) va por portalGet_/portalPost_ y
  // siempre manda el ID token.
  // Las funciones obtenerDiagsPorEmail y buscarDiagPorNumero se mantienen:
  // portalGet_ vive en otro archivo del proyecto de Apps Script que no está
  // en este repo y podría usarlas.

  if (action === "admin_todos_diags") {
    return jsonResponse({ ok: true, diagnosticos: obtenerTodosLosDiags() });
  }
  if (action === "admin_todas_citas") {
    return jsonResponse({ ok: true, citas: obtenerTodasLasCitas() });
  }
  if (action === "admin_accesos") {
    return jsonResponse({ ok: true, accesos: leerAccesos_() });
  }

  if (action === "admin_llamados") {
    return jsonResponse({ ok: true, llamados: obtenerTodosLosLlamados() });
  }

  // v4.0: verificar_acceso — lo llama login.html después del botón de Google.
  // v4.6: el rol se calcula sobre el email del ID token, no sobre uno que
  // llegue como parámetro. Antes cualquiera podía preguntar el rol de un
  // email ajeno (y saber quién es cliente) y, con AUTO_REGISTRO, darlo de
  // alta en la hoja de accesos. Ahora sólo se puede registrar a uno mismo.
  // Nota: un email de la hoja "Administradores" recibe rol 'admin' acá (lo
  // manda a admin.html), pero las acciones de admin del servidor sólo
  // aceptan ADMIN_EMAILS. Es así desde v4.0; no se tocó.
  if (action === "verificar_acceso") {
    var tokV = verificarToken_(e.parameter.credential);
    if (!tokV.ok) return jsonResponse({ ok: false, rol: 'ninguno', error: tokV.error });
    var emailV = tokV.email;
    if (esAdmin(emailV)) return jsonResponse({ ok: true, rol: 'admin' });
    var esAdminSheet   = buscarEnAccesos('admin', emailV).encontrado;
    if (esAdminSheet) return jsonResponse({ ok: true, rol: 'admin' });
    var esClienteSheet = buscarEnAccesos('cliente', emailV).encontrado;
    if (esClienteSheet) return jsonResponse({ ok: true, rol: 'cliente' });
    if (AUTO_REGISTRO) {
      getHojaAccesos('cliente').appendRow(["", emailV]);
      return jsonResponse({ ok: true, rol: 'cliente' });
    }
    return jsonResponse({ ok: true, rol: 'ninguno' });
  }

  if (action === "get_clientes_autorizados") {
    return jsonResponse({ ok: true, usuarios: listarAccesos('cliente') });
  }
  if (action === "get_admins") {
    return jsonResponse({ ok: true, usuarios: listarAccesos('admin') });
  }

  // v4.3: numeración correlativa de Documentos (Presupuestos/Hojas/Remitos)
  if (action === "siguiente_numero_doc") {
    return jsonResponse(obtenerSiguienteNumeroDoc(e.parameter));
  }
  // v4.4: listado de documentos (por cliente opcional) y datos completos de clientes
  if (action === "listar_documentos") {
    return jsonResponse(listar_documentos(e.parameter));
  }
  if (action === "listar_clientes_completo") {
    return jsonResponse(listar_clientes_completo());
  }

  // Respuesta por defecto. La versión sirve para comprobar desde el
  // navegador (abriendo la URL /exec sin parámetros) qué código quedó
  // publicado en cada implementación.
  return jsonResponse({ ok: true, info: "Cyclops API v4.7" });
}

// ── Gestión de usuarios v4.0 ──────────────────────────────────
function accion_nuevo_usuario(p) {
  var tipo  = p.tipo || 'cliente';
  var email = (p.email || "").toLowerCase().trim();
  if (!email) return jsonResponse({ ok: false, error: "Email requerido" });
  var busq = buscarEnAccesos(tipo, email);
  if (busq.encontrado) return jsonResponse({ ok: false, error: "El email ya existe" });
  getHojaAccesos(tipo).appendRow([p.nombre || "", email]);
  return jsonResponse({ ok: true });
}

function accion_editar_usuario(p) {
  var tipo     = p.tipo || 'cliente';
  var rowIndex = parseInt(p.rowIndex);
  if (isNaN(rowIndex) || rowIndex < 0) return jsonResponse({ ok: false, error: "rowIndex inválido" });
  var hoja      = getHojaAccesos(tipo);
  var filaSheet = rowIndex + 2;
  if (filaSheet > hoja.getLastRow()) return jsonResponse({ ok: false, error: "Fila no existe" });
  if (p.nombre !== undefined) hoja.getRange(filaSheet, 1).setValue(p.nombre);
  if (p.email  !== undefined) hoja.getRange(filaSheet, 2).setValue((p.email || "").toLowerCase().trim());
  return jsonResponse({ ok: true });
}

function accion_eliminar_usuario(p) {
  var tipo     = p.tipo || 'cliente';
  var rowIndex = parseInt(p.rowIndex);
  if (isNaN(rowIndex) || rowIndex < 0) return jsonResponse({ ok: false, error: "rowIndex inválido" });
  var hoja      = getHojaAccesos(tipo);
  var filaSheet = rowIndex + 2;
  if (filaSheet > hoja.getLastRow()) return jsonResponse({ ok: false, error: "Fila no existe" });
  hoja.deleteRow(filaSheet);
  return jsonResponse({ ok: true });
}

// ── Verificación de credencial de Google (SEC) ───────────────
// Toda acción de administración exige un ID token de Google válido:
// firma y vencimiento los valida Google (tokeninfo); acá se comprueba
// audiencia (nuestro client ID), emisor, email verificado y que el email
// esté en ADMIN_EMAILS. Sin credential, o con uno inválido, se rechaza.
var GOOGLE_CLIENT_ID = "554493281183-kq61svbdeh0t0gmrbdrokqn7t87jvsa7.apps.googleusercontent.com";
var ADMIN_VERIFICADO_ = "";

function verificarCredencial_(cred) {
  var r = verificarToken_(cred);
  if (!r.ok) return r;
  if (!esAdmin(r.email)) return { ok: false, error: "no_autorizado" };
  return r;
}

// Valida un ID token de Google de cualquier usuario (cliente o admin) y
// devuelve su email verificado. No mira roles: eso lo decide quien llama.
// v4.6: separado de verificarCredencial_ para poder identificar a un
// cliente sin exigir que sea admin (verificar_acceso).
// Por qué tokeninfo y no verificar la firma acá: Apps Script no trae una
// librería de JWT/RSA y bajar las claves públicas de Google y validarlas a
// mano es código delicado. tokeninfo es el endpoint oficial de Google y
// valida firma y vencimiento; acá se revisan audiencia, emisor y email.
// ── Accesos rápidos del panel (16/12/2026, v4.7) ──────────────────────
// Las tarjetas de "Accesos rápidos" de admin.html se editan desde el panel
// y se guardan en la hoja "Accesos" de esta planilla, para verlas iguales
// desde cualquier PC o celular. Opción descartada: localStorage, que sólo
// vale para un navegador y se pierde al borrar sus datos.
// Si la hoja no existe, leerAccesos_ devuelve null y el panel muestra su
// lista por defecto: no hace falta crear nada a mano.
// Se valida acá aunque sólo escribe un admin, porque lo guardado termina
// en un href: sólo http(s) (javascript: o data: ejecutarían código al hacer
// clic), icono y color de una lista fija, y textos cortos.
var SHEET_ACCESOS = "Accesos";
var COLORES_ACCESO_ = { rojo: 1, azul: 1, verde: 1, amarillo: 1, violeta: 1, gris: 1 };

function leerAccesos_() {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ACCESOS);
  if (!hoja || hoja.getLastRow() < 2) return null;
  return hoja.getRange(2, 1, hoja.getLastRow() - 1, 5).getValues()
    .filter(function (f) { return f[0] && f[2]; })
    .map(function (f) {
      return { titulo: String(f[0]), detalle: String(f[1]), url: String(f[2]),
               icono: String(f[3]), color: String(f[4]) };
    });
}

function admin_guardar_accesos_(p) {
  var lista;
  try { lista = JSON.parse(p.accesos || "[]"); } catch (err) { return jsonResponse({ ok: false, error: "formato_invalido" }); }
  if (!Array.isArray(lista) || lista.length > 40) return jsonResponse({ ok: false, error: "formato_invalido" });
  var filas = [];
  for (var i = 0; i < lista.length; i++) {
    var a = lista[i] || {};
    var titulo = String(a.titulo || "").trim().slice(0, 60);
    var url = String(a.url || "").trim().slice(0, 500);
    if (!titulo || !/^https?:\/\/[^\s]+$/i.test(url)) {
      return jsonResponse({ ok: false, error: "acceso_invalido", fila: i + 1 });
    }
    var icono = /^fa[bsr]? fa-[a-z0-9-]+$/.test(String(a.icono || "")) ? String(a.icono) : "fas fa-link";
    var color = COLORES_ACCESO_[a.color] ? a.color : "gris";
    filas.push([textoSeguro_(titulo, 60), textoSeguro_(String(a.detalle || "").trim(), 80), url, icono, color]);
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_ACCESOS) || ss.insertSheet(SHEET_ACCESOS);
  hoja.clearContents();
  hoja.getRange(1, 1, 1, 5).setValues([["Título", "Detalle", "URL", "Icono", "Color"]]);
  if (filas.length) hoja.getRange(2, 1, filas.length, 5).setValues(filas);
  return jsonResponse({ ok: true, accesos: leerAccesos_() || [] });
}

// ── Permisos (16/12/2026) ────────────────────────────────────────────
// El 16/12 el panel de admin mostraba todo en cero: cada acción devolvía
// "error_verificacion" porque Google rechazaba UrlFetchApp.fetch con "No
// cuentas con el permiso ... script.external_request". El script se ejecuta
// como el dueño, y el dueño nunca había aceptado ese permiso (o Google lo
// revocó). Las versiones publicadas no piden permisos solas: hay que correr
// una función desde el editor para que aparezca la pantalla de Google.
// Para eso existe esta función: elegirla en el editor, "Ejecutar", aceptar.
// No toca la planilla ni manda correos; sólo consulta una URL pública.
function autorizarPermisos() {
  var r = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token=x", { muteHttpExceptions: true });
  Logger.log("UrlFetchApp OK, respuesta " + r.getResponseCode() + " (400 es lo esperado: el token es de prueba)");
}

// La caché (5 min como mucho, nunca más allá del vencimiento) evita una
// llamada a Google por cada pedido del panel. La clave es el SHA-256 del
// token, no el token, para no dejarlo guardado en texto plano.
function verificarToken_(cred) {
  cred = String(cred || "");
  if (!cred) return { ok: false, error: "sin_credencial" };
  var cache = CacheService.getScriptCache();
  var key = "tok_" + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, cred));
  var hit = cache.get(key);
  if (hit) return { ok: true, email: hit };
  var resp;
  try {
    resp = UrlFetchApp.fetch(
      "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(cred),
      { muteHttpExceptions: true });
  } catch (err) { return { ok: false, error: "error_verificacion" }; }
  var code = resp.getResponseCode();
  if (code === 400) return { ok: false, error: "sesion_vencida" };
  if (code !== 200) return { ok: false, error: "error_verificacion" };
  var t;
  try { t = JSON.parse(resp.getContentText()); } catch (err2) { return { ok: false, error: "error_verificacion" }; }
  var ahora = Math.floor(Date.now() / 1000);
  var exp = parseInt(t.exp, 10);
  if (!exp || exp <= ahora) return { ok: false, error: "sesion_vencida" };
  if (t.aud !== GOOGLE_CLIENT_ID) return { ok: false, error: "no_autorizado" };
  if (t.iss !== "accounts.google.com" && t.iss !== "https://accounts.google.com") return { ok: false, error: "no_autorizado" };
  if (String(t.email_verified) !== "true") return { ok: false, error: "no_autorizado" };
  var email = String(t.email || "").toLowerCase().trim();
  if (!email) return { ok: false, error: "no_autorizado" };
  cache.put(key, email, Math.max(1, Math.min(300, exp - ahora)));
  return { ok: true, email: email };
}

// Límite simple de pedidos por clave y ventana (segundos). Devuelve true si
// todavía está dentro del límite. Frena el envío masivo de correos y altas.
// Por qué CacheService y no una hoja: es memoria, no gasta cuota de
// SpreadsheetApp y vence sola. Contras aceptados: el contador no es atómico
// (dos pedidos simultáneos pueden contar uno), cada put renueva el
// vencimiento (la ventana se corre mientras siga el abuso) y Google puede
// vaciar la caché antes de tiempo. Para frenar un script que manda cientos
// de pedidos alcanza; no es una cuenta exacta.
function dentroDelLimite_(clave, maximo, ventanaSeg) {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get("lim_" + clave) || 0) + 1;
  cache.put("lim_" + clave, String(n), ventanaSeg);
  return n <= maximo;
}

// v4.6: todo lo que manda el chatbot público pasa por acá antes de tocar la
// hoja, el PDF o el correo. Por qué hace falta:
// - XSS almacenado: el panel de admin mostraba la severidad sin escapar. Un
//   visitante podía mandar código en ese campo, que corría en la sesión del
//   admin y se llevaba su ID token. El panel ya escapa (admin.html v4.6),
//   pero se corta también acá: si algún día otra pantalla olvida escapar,
//   el dato ya viene limpio.
// - Inyección de fórmulas: setValue("=IMPORTXML(...)") crea una fórmula
//   en Sheets que puede mandar datos de la planilla a un servidor ajeno.
//   Se antepone un apóstrofo, que Sheets toma como "esto es texto".
// - Tamaño: un texto de varios MB llenaba la hoja y el PDF. 2000
//   caracteres alcanza de sobra para cualquier respuesta del chatbot.
// Opción descartada: rechazar el pedido si trae algo raro. El chatbot lo
// usan clientes reales; se prefiere guardar el dato limpio y no perderlo.
var SEVERIDADES_ = { baja: 1, media: 1, alta: 1, critica: 1 };

function textoSeguro_(v, max) {
  var s = String(v == null ? "" : v).slice(0, max || 2000);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

function limpiarDiagPublico_(p) {
  var limpio = {};
  Object.keys(p || {}).forEach(function (k) {
    var v = p[k];
    if (Array.isArray(v)) limpio[k] = v.slice(0, 30).map(function (x) { return textoSeguro_(x, 500); });
    else if (v !== null && typeof v === "object") return;   // no se esperan objetos anidados
    else limpio[k] = textoSeguro_(v, 2000);
  });
  var sev = String(limpio.severidad || "").toLowerCase();
  limpio.severidad = SEVERIDADES_[sev] ? sev : "media";
  // Estado y número los pone el servidor, nunca el visitante.
  delete limpio.estado;
  delete limpio.diagNum;
  return limpio;
}

// Lo usa registro_cliente para no pisar datos de un cliente que ya existe.
// Mira la hoja Clientes (la de datos de contacto), que es la que
// actualizarPerfilCompleto modificaría.
function clienteExiste_(email) {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_CLIENTES);
  var datos = hoja.getDataRange().getValues();
  var e = String(email || "").toLowerCase().trim();
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]).toLowerCase().trim() === e) return true;
  }
  return false;
}

// Devuelve null si el pedido es de un admin; si no, la respuesta de rechazo.
function exigirAdmin_(p) {
  var r = verificarCredencial_(p && p.credential);
  if (r.ok) { ADMIN_VERIFICADO_ = r.email; return null; }
  return jsonResponse({ ok: false, error: r.error });
}

function esAdmin(email) {
  if (!email) return false;
  var e = String(email).toLowerCase().trim();
  for (var i = 0; i < ADMIN_EMAILS.length; i++) {
    if (ADMIN_EMAILS[i].toLowerCase() === e) return true;
  }
  return false;
}

// ════════════════════════════════════════════════════════════
// SHEET — DIAGNÓSTICOS
// ════════════════════════════════════════════════════════════

function guardarDiagnostico(p) {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_DIAG);
  asegurarColumnasDiag();

  var sintomaEquipo = "";
  if (p.equipo && p.sintoma && p.equipo !== p.sintoma) sintomaEquipo = String(p.equipo) + " / " + String(p.sintoma);
  else if (p.sintoma) sintomaEquipo = String(p.sintoma);
  else if (p.equipo)  sintomaEquipo = String(p.equipo);

  var resumenFinal = "";
  var resumenRaw   = String(p.resumen || "").replace(/\n\n💰.*$/s, "").trim();
  if (resumenRaw.length > 50) {
    resumenFinal = resumenRaw;
  } else {
    var partes = [];
    if (p.equipo)   partes.push("Equipo: " + String(p.equipo));
    if (p.sintoma)  partes.push("Síntoma: " + String(p.sintoma));
    if (p.duracion) partes.push("Tiempo: " + String(p.duracion));
    if (resumenRaw && partes.indexOf(resumenRaw) === -1) partes.push(resumenRaw);
    resumenFinal = partes.join(". ");
  }

  var pasosStr = "";
  if (p.pasos) pasosStr = (typeof p.pasos === "string") ? p.pasos : p.pasos.join(" | ");

  var cab    = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
  var colMap = {};
  cab.forEach(function(col, idx) { if (col) colMap[String(col).trim()] = idx + 1; });

  var newRow = hoja.getLastRow() + 1;
  function setC(colName, val) {
    var c = colMap[colName];
    if (c) hoja.getRange(newRow, c).setValue(val || "");
  }

  setC("Nº Diagnóstico",  p.diagNum    || "");
  setC("Fecha",           p.fecha      || new Date().toLocaleString("es-AR"));
  setC("Nombre",          p.nombre     || "");
  setC("Email",           p.email      || "");
  setC("Servicio",        p.servicio   || "");
  setC("Síntoma / Equipo", sintomaEquipo);
  setC("Resumen",         resumenFinal);
  setC("Severidad",       p.severidad  || "");
  setC("Risk Warning",    p.riskWarning|| "");
  setC("PDF",             p.pdf_url    || "");
  setC("Pasos",           pasosStr);
  setC("Estado",          "nuevo");
  setC("Categoria",       p.categoria  || "");
  setC("Canal",           p.canal      || "");
}

// [FIX v4.1] admin_editar_diag: busca por diagNum (robusto), rowIndex como fallback
function admin_editar_diag(p) {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var hoja  = ss.getSheetByName(SHEET_DIAG);
  asegurarColumnasDiag();

  var datos = hoja.getDataRange().getValues();
  var cab   = datos[0];
  var colMap = {};
  cab.forEach(function(col, idx) { if (col) colMap[String(col).trim()] = idx + 1; });

  var filaSheet  = -1;
  var diagNumCol = colMap["Nº Diagnóstico"] || 1;

  // Buscar por diagNum primero (más confiable)
  if (p.diagNum) {
    for (var i = 1; i < datos.length; i++) {
      if (String(datos[i][diagNumCol - 1] || "").toUpperCase() === String(p.diagNum).toUpperCase()) {
        filaSheet = i + 1;
        break;
      }
    }
  }

  // Fallback: rowIndex directo
  if (filaSheet < 0 && p.rowIndex !== undefined && p.rowIndex !== "") {
    var ri = parseInt(p.rowIndex);
    if (!isNaN(ri) && ri >= 0) filaSheet = ri + 2;
  }

  if (filaSheet < 0 || filaSheet > hoja.getLastRow()) {
    return jsonResponse({ ok: false, error: "Fila no encontrada para diagNum: " + (p.diagNum || "?") });
  }

  function setVal(colName, val) {
    if (val === undefined || val === null) return;
    var col = colMap[colName];
    if (!col) return;
    hoja.getRange(filaSheet, col).setValue(val);
  }

  var sintomaEquipo = "";
  if (p.equipo && p.sintoma && p.equipo !== p.sintoma) sintomaEquipo = String(p.equipo) + " / " + String(p.sintoma);
  else if (p.sintoma || p.equipo) sintomaEquipo = String(p.sintoma || p.equipo || "");

  if (p.nombre)        setVal("Nombre",          p.nombre);
  if (p.email)         setVal("Email",            p.email);
  if (p.servicio)      setVal("Servicio",         p.servicio);
  if (sintomaEquipo)   setVal("Síntoma / Equipo", sintomaEquipo);
  if (p.diagnostico)   setVal("Resumen",          p.diagnostico);
  if (p.severidad)     setVal("Severidad",        p.severidad);
  if (p.estado)        setVal("Estado",           p.estado);
  if (p.tecnico)       setVal("Técnico",          p.tecnico);
  if (p.presupuesto !== undefined && p.presupuesto !== "") setVal("Presupuesto", p.presupuesto);
  if (p.notas)         setVal("Notas Admin",      p.notas);
  if (p.categoria !== undefined) setVal("Categoria", p.categoria);
  if (p.canal     !== undefined) setVal("Canal",     p.canal);
  if (p.leido_por)     setVal("Leido por",        p.leido_por);
  if (p.fecha_lectura) setVal("Fecha lectura",    p.fecha_lectura);

  return jsonResponse({ ok: true, updated: filaSheet, diagNum: p.diagNum });
}

// [FIX v4.1] actualizarEstadoDiag: usa colMap (robusto)
function actualizarEstadoDiag(diagNum, nuevoEstado, adminEmail) {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var hoja  = ss.getSheetByName(SHEET_DIAG);
  var datos = hoja.getDataRange().getValues();
  var cab   = datos[0];
  var colMap = {};
  cab.forEach(function(col, idx) { if (col) colMap[String(col).trim()] = idx + 1; });

  var diagNumCol = colMap["Nº Diagnóstico"] || 1;
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][diagNumCol - 1] || "").toUpperCase() === String(diagNum).toUpperCase()) {
      var estadoCol = colMap["Estado"];
      if (estadoCol) hoja.getRange(i + 1, estadoCol).setValue(nuevoEstado || "nuevo");
      var leidoCol  = colMap["Leido por"];
      var fechaLCol = colMap["Fecha lectura"];
      if (leidoCol)  hoja.getRange(i + 1, leidoCol).setValue(adminEmail);
      if (fechaLCol) hoja.getRange(i + 1, fechaLCol).setValue(new Date().toLocaleString("es-AR"));
      return true;
    }
  }
  return false;
}

function obtenerDiagsPorEmail(email) {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var hoja  = ss.getSheetByName(SHEET_DIAG);
  var datos = hoja.getDataRange().getValues();
  var cab   = datos[0];
  var res   = [];
  var emailIdx = cab.indexOf("Email"); if (emailIdx < 0) emailIdx = 3;
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][emailIdx] || "").toLowerCase().trim() === String(email).toLowerCase().trim()) {
      res.push(mapearFila(cab, datos[i], i));
    }
  }
  return res.reverse();
}

// [FIX v4.1] Sin .reverse() — el frontend ordena con sort de columnas
function obtenerTodosLosDiags() {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var hoja  = ss.getSheetByName(SHEET_DIAG);
  var datos = hoja.getDataRange().getValues();
  var cab   = datos[0];
  var res   = [];
  for (var i = 1; i < datos.length; i++) {
    if (datos[i].some(function(c){ return c !== ""; })) {
      res.push(mapearFila(cab, datos[i], i));
    }
  }
  return res;
}

function buscarDiagPorNumero(diagNum) {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var hoja  = ss.getSheetByName(SHEET_DIAG);
  var datos = hoja.getDataRange().getValues();
  var cab   = datos[0];
  var diagIdx = cab.indexOf("Nº Diagnóstico"); if (diagIdx < 0) diagIdx = 0;
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][diagIdx] || "").toUpperCase() === diagNum) return mapearFila(cab, datos[i], i);
  }
  return null;
}

// [FIX v4.1] Incluye rowIndex real (base-0 desde datos), serializa Dates
function mapearFila(cab, fila, filaRealIdx) {
  var obj = {};
  cab.forEach(function(col, idx) {
    var key = String(col || "col_" + idx).trim();
    if (key === "Nº Diagnóstico")                                   key = "diagNum";
    if (key === "Fecha")                                            key = "fecha";
    if (key === "Nombre")                                           key = "nombre";
    if (key === "Email")                                            key = "email";
    if (key === "Servicio")                                         key = "servicio";
    if (key === "Síntoma / Equipo" || key === "Síntoma / Equipo ")  key = "sintoma";
    if (key === "Resumen")                                          key = "resumen";
    if (key === "Severidad")                                        key = "severidad";
    if (key === "Risk Warning")                                     key = "riskWarning";
    if (key === "PDF")                                              key = "pdf_url";
    if (key === "Pasos")                                            key = "pasos";
    if (key === "Estado")                                           key = "estado";
    if (key === "Leido por")                                        key = "leido_por";
    if (key === "Fecha lectura")                                    key = "fecha_lectura";
    if (key === "Técnico")                                          key = "tecnico";
    if (key === "Presupuesto")                                      key = "presupuesto";
    if (key === "Notas Admin")                                      key = "notas";
    if (key === "Categoria")                                        key = "categoria";
    if (key === "Canal")                                            key = "canal";
    var val = fila[idx];
    if (val instanceof Date) val = val.toLocaleString("es-AR");
    obj[key] = val;
  });
  if (!obj.estado)        obj.estado        = "nuevo";
  if (!obj.leido_por)     obj.leido_por     = "";
  if (!obj.fecha_lectura) obj.fecha_lectura = "";
  // [FIX v4.1] rowIndex base-0 desde datos (fila 2 del sheet = idx 1 en datos = rowIndex 0)
  obj.rowIndex = filaRealIdx - 1;
  return obj;
}

// ════════════════════════════════════════════════════════════
// PDF — GENERA EL BLOB Y LO SUBE A DRIVE (v2.4, sin cambios)
// ════════════════════════════════════════════════════════════

function generarPDFBlob(p) {
  var sevLabels = {
    critica: "RIESGO CRÍTICO",
    alta:    "RIESGO ELEVADO",
    media:   "A TENER EN CUENTA",
    baja:    "SITUACIÓN ESTABLE"
  };
  var sevBorderColors = {
    critica: "#ef4444",
    alta:    "#f59e0b",
    media:   "#2563eb",
    baja:    "#22c55e"
  };
  var sev      = String(p.severidad || "media").toLowerCase();
  var sevLabel = sevLabels[sev]       || "A TENER EN CUENTA";
  var sevColor = sevBorderColors[sev] || "#2563eb";

  function clean(txt) {
    return String(txt || "")
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/[^\u0000-\u007F\u00C0-\u024F\u00A0-\u00FF]/g, " ")
      .replace(/\s{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  var resumenFinal = "";
  if (p.resumen && p.resumen.length > 30) {
    resumenFinal = clean(p.resumen.replace(/\n\n.*USD.*/s, ""));
  } else {
    var partes = [];
    if (p.equipo)   partes.push("Equipo: " + clean(p.equipo));
    if (p.sintoma)  partes.push("Síntoma: " + clean(p.sintoma));
    if (p.duracion) partes.push("Tiempo: " + clean(p.duracion));
    resumenFinal = partes.join(". ");
  }

  var pasosArr = [];
  if (p.pasos) {
    if (typeof p.pasos === "string") {
      pasosArr = p.pasos.split(" | ").map(function(s){ return clean(s); }).filter(Boolean);
    } else if (Array.isArray(p.pasos)) {
      pasosArr = p.pasos.map(clean).filter(Boolean);
    }
  }

  var sintomaParaPDF = "";
  if (p.equipo && p.sintoma && p.equipo !== p.sintoma) {
    sintomaParaPDF = clean(p.equipo) + " / " + clean(p.sintoma);
  } else {
    sintomaParaPDF = clean(p.sintoma || p.equipo || "");
  }

  var docName = "DIAG_" + (p.diagNum || Date.now());
  var doc     = DocumentApp.create(docName);
  var body    = doc.getBody();

  var styleLabel = {};
  styleLabel[DocumentApp.Attribute.FONT_SIZE]        = 8;
  styleLabel[DocumentApp.Attribute.BOLD]             = true;
  styleLabel[DocumentApp.Attribute.FOREGROUND_COLOR] = "#94a3b8";

  var styleBody = {};
  styleBody[DocumentApp.Attribute.FONT_SIZE]        = 11;
  styleBody[DocumentApp.Attribute.FOREGROUND_COLOR] = "#475569";

  body.clear();

  body.appendParagraph("Soporte Cyclops")
      .setFontSize(20).setBold(true).setForegroundColor("#1a3a5c");
  body.appendParagraph("soportecyclops.com.ar  ·  WhatsApp +54 9 11 5175-8025  ·  Tel. +54 9 11 6680-4450  ·  contacto@soportecyclops.com.ar")
      .setFontSize(10).setForegroundColor("#64748b");
  body.appendParagraph("").setSpacingAfter(4);
  body.appendHorizontalRule();
  body.appendParagraph("").setSpacingAfter(4);

  body.appendParagraph("INFORME DE DIAGNÓSTICO TÉCNICO")
      .setFontSize(13).setBold(true).setForegroundColor("#2563eb");
  body.appendParagraph("").setSpacingAfter(2);
  body.appendParagraph("Nº " + (p.diagNum || "—") + "   |   " + (p.fecha || ""))
      .setFontSize(10).setBold(true).setForegroundColor("#2563eb");
  body.appendParagraph("").setSpacingAfter(4);

  var tblDatos = body.appendTable([
    ["CLIENTE",  p.nombre   || "—"],
    ["EMAIL",    p.email    || "—"],
    ["SERVICIO", p.servicio || "—"]
  ]);
  tblDatos.setColumnWidth(0, 100);
  tblDatos.setColumnWidth(1, 350);
  for (var ri = 0; ri < 3; ri++) {
    tblDatos.getCell(ri, 0).getChild(0).asParagraph()
      .setFontSize(8).setBold(true).setForegroundColor("#94a3b8");
    tblDatos.getCell(ri, 1).getChild(0).asParagraph()
      .setFontSize(11).setBold(ri === 0).setForegroundColor("#1e293b");
  }

  body.appendParagraph("").setSpacingAfter(4);
  body.appendParagraph("NIVEL DE RIESGO").setAttributes(styleLabel);
  body.appendParagraph(sevLabel).setFontSize(13).setBold(true).setForegroundColor(sevColor);
  body.appendParagraph("").setSpacingAfter(4);

  if (sintomaParaPDF) {
    body.appendParagraph("SÍNTOMA PRINCIPAL").setAttributes(styleLabel);
    body.appendParagraph(sintomaParaPDF).setAttributes(styleBody);
    if (p.duracion) {
      body.appendParagraph("Desde: " + clean(p.duracion)).setFontSize(10).setForegroundColor("#94a3b8");
    }
    body.appendParagraph("").setSpacingAfter(2);
  }

  if (resumenFinal) {
    body.appendParagraph("RESUMEN DEL DIAGNÓSTICO").setAttributes(styleLabel);
    body.appendParagraph(resumenFinal).setAttributes(styleBody);
    body.appendParagraph("").setSpacingAfter(2);
  }

  if (p.riskWarning) {
    body.appendParagraph("NOTA TÉCNICA DE RIESGO").setAttributes(styleLabel);
    body.appendParagraph(clean(p.riskWarning)).setFontSize(11).setForegroundColor("#78350f").setBold(false);
    body.appendParagraph("").setSpacingAfter(2);
  }

  if (pasosArr.length > 0) {
    body.appendParagraph("EVALUACIÓN TÉCNICA Y PASOS RECOMENDADOS").setAttributes(styleLabel);
    pasosArr.forEach(function(paso, i) {
      body.appendParagraph((i + 1) + ". " + paso)
          .setFontSize(11).setForegroundColor("#1e293b").setSpacingAfter(4);
    });
    body.appendParagraph("").setSpacingAfter(2);
  }

  body.appendHorizontalRule();
  body.appendParagraph("").setSpacingAfter(2);
  body.appendParagraph(
    "Soporte Cyclops  ·  WhatsApp +54 9 11 5175-8025  ·  Tel. +54 9 11 6680-4450  ·  contacto@soportecyclops.com.ar\n" +
    "CABA y Gran Buenos Aires  ·  Este informe es orientativo y no reemplaza el diagnóstico técnico presencial."
  ).setFontSize(8).setForegroundColor("#94a3b8").setAlignment(DocumentApp.HorizontalAlignment.CENTER);

  doc.saveAndClose();

  var docId   = doc.getId();
  var pdfBlob = DriveApp.getFileById(docId)
    .getAs("application/pdf")
    .setName("diagnostico-" + (p.diagNum || "cyclops") + ".pdf");

  var folder  = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  var pdfFile = folder.createFile(pdfBlob);
  pdfFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  DriveApp.getFileById(docId).setTrashed(true);

  var blobParaEmail = DriveApp.getFileById(pdfFile.getId()).getBlob();
  return { blob: blobParaEmail, url: "https://drive.google.com/file/d/" + pdfFile.getId() + "/view" };
}

// ════════════════════════════════════════════════════════════
// EMAIL AL CLIENTE — HTML completo (restaurado desde v4.0)
// ════════════════════════════════════════════════════════════

function enviarEmailCliente(p, pdfBlob) {
  var sevLabels = {
    critica: "Riesgo crítico",
    alta:    "Riesgo elevado",
    media:   "A tener en cuenta",
    baja:    "Situación estable"
  };
  var sev      = String(p.severidad || "media").toLowerCase();
  var sevLabel = sevLabels[sev] || "A tener en cuenta";
  var subject  = "Tu diagnóstico técnico Soporte Cyclops — " + (p.diagNum || "");

  var htmlBody =
    "<div style='font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;'>" +
    "<div style='background:#1a3a5c;padding:24px 28px;border-radius:8px 8px 0 0;'>" +
      "<div style='font-size:20px;font-weight:700;color:#ffffff;'>Soporte Cyclops</div>" +
      "<div style='font-size:11px;color:#93c5fd;margin-top:4px;'>soportecyclops.com.ar  ·  WhatsApp +54 9 11 5175-8025  ·  Tel. +54 9 11 6680-4450</div>" +
    "</div>" +
    "<div style='background:#f8fafc;padding:28px;border-radius:0 0 8px 8px;border:1px solid #e2e8f0;border-top:none;'>" +
      "<p style='font-size:15px;margin:0 0 16px;'>Hola <strong>" + (p.nombre || "cliente") + "</strong>,</p>" +
      "<p style='color:#475569;line-height:1.6;margin:0 0 20px;'>Completaste tu diagnóstico técnico. Adjuntamos el informe en PDF.</p>" +
      "<div style='background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:18px 20px;margin-bottom:20px;'>" +
        "<div style='font-size:9px;font-weight:700;color:#94a3b8;text-transform:uppercase;margin-bottom:10px;'>RESUMEN</div>" +
        "<div style='margin-bottom:8px;'><span style='font-size:11px;color:#94a3b8;'>N° </span><strong style='color:#2563eb;'>" + (p.diagNum || "—") + "</strong></div>" +
        "<div style='margin-bottom:8px;'><span style='font-size:11px;color:#94a3b8;'>Servicio: </span>" + (p.servicio || "—") + "</div>" +
        "<div><span style='font-size:11px;color:#94a3b8;'>Nivel: </span><strong>" + sevLabel + "</strong></div>" +
      "</div>" +
      "<p style='color:#475569;line-height:1.6;margin:0 0 20px;'>Un técnico va a revisar tu diagnóstico y te va a contactar a la brevedad para darte un presupuesto.</p>" +
      "<a href='https://wa.me/5491151758025' style='display:inline-block;background:#25D366;color:#ffffff;padding:12px 24px;border-radius:50px;font-weight:700;font-size:14px;text-decoration:none;'>Contactar por WhatsApp</a>" +
    "</div>" +
    "<div style='text-align:center;padding:16px;font-size:11px;color:#94a3b8;'>Soporte Cyclops  ·  CABA y Gran Buenos Aires</div>" +
    "</div>";

  var textBody =
    "Hola " + (p.nombre || "cliente") + ",\n\n" +
    "Completaste tu diagnóstico en soportecyclops.com.ar.\n" +
    "N° " + (p.diagNum || "—") + " — " + (p.servicio || "—") + " — " + sevLabel + "\n\n" +
    "Un técnico te va a contactar a la brevedad.\n" +
    "WhatsApp: https://wa.me/5491151758025\n\n" +
    "Soporte Cyclops · soportecyclops.com.ar";

  GmailApp.sendEmail(p.email, subject, textBody, {
    htmlBody:    htmlBody,
    attachments: pdfBlob ? [pdfBlob] : [],
    name:        "Soporte Cyclops",
    replyTo:     "contacto@soportecyclops.com.ar"
  });
}

// ════════════════════════════════════════════════════════════
// NUMERACIÓN SECUENCIAL (v2.4, sin cambios)
// ════════════════════════════════════════════════════════════

function generarDiagNumServidor() {
  var ss      = SpreadsheetApp.getActiveSpreadsheet();
  var hoja    = ss.getSheetByName(SHEET_CONTADOR);
  var fecha   = getFechaHoy();
  var datos   = hoja.getDataRange().getValues();
  var filaIdx = -1;
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]) === fecha) { filaIdx = i + 1; break; }
  }
  var nuevoNum;
  if (filaIdx === -1) { nuevoNum = 1; hoja.appendRow([fecha, nuevoNum]); }
  else { nuevoNum = Number(datos[filaIdx - 1][1]) + 1; hoja.getRange(filaIdx, 2).setValue(nuevoNum); }
  return "DIAG-" + fecha + "-" + String(nuevoNum).padStart(4, "0");
}

function getFechaHoy() {
  var h  = new Date();
  var dd = String(h.getDate()).padStart(2, "0");
  var mm = String(h.getMonth() + 1).padStart(2, "0");
  var aa = String(h.getFullYear()).slice(-2);
  return dd + mm + aa;
}

// ════════════════════════════════════════════════════════════
// SHEET — CLIENTES historial (v2.4, sin cambios)
// ════════════════════════════════════════════════════════════

function actualizarCliente(p) {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_CLIENTES);
  if (hoja.getLastRow() === 0) {
    hoja.appendRow(["email","nombre","primer_diag","total_diags","ultimo_diag","ultima_fecha","telefono","direccion","localidad","cp","empresa","nota"]);
  }
  var datos   = hoja.getDataRange().getValues();
  var filaIdx = -1;
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]).toLowerCase() === String(p.email).toLowerCase()) { filaIdx = i + 1; break; }
  }
  if (filaIdx === -1) {
    hoja.appendRow([p.email, p.nombre, p.diagNum, 1, p.diagNum, p.fecha, "","","","","",""]);
  } else {
    var total = Number(datos[filaIdx - 1][3]) || 0;
    hoja.getRange(filaIdx, 2).setValue(p.nombre);
    hoja.getRange(filaIdx, 4).setValue(total + 1);
    hoja.getRange(filaIdx, 5).setValue(p.diagNum);
    hoja.getRange(filaIdx, 6).setValue(p.fecha);
  }
}

function actualizarPerfilCompleto(p) {
  var ss      = SpreadsheetApp.getActiveSpreadsheet();
  var hoja    = ss.getSheetByName(SHEET_CLIENTES);
  var datos   = hoja.getDataRange().getValues();
  var filaIdx = -1;
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]).toLowerCase() === String(p.email || "").toLowerCase()) { filaIdx = i + 1; break; }
  }
  if (filaIdx === -1) {
    hoja.appendRow([p.email, p.nombre||"","",0,"","", p.telefono||"",p.direccion||"",p.localidad||"",p.cp||"",p.empresa||"",p.nota||""]);
  } else {
    if (p.nombre    !== undefined) hoja.getRange(filaIdx, 2).setValue(p.nombre);
    if (p.telefono  !== undefined) hoja.getRange(filaIdx, 7).setValue(p.telefono);
    if (p.direccion !== undefined) hoja.getRange(filaIdx, 8).setValue(p.direccion);
    if (p.localidad !== undefined) hoja.getRange(filaIdx, 9).setValue(p.localidad);
    if (p.cp        !== undefined) hoja.getRange(filaIdx, 10).setValue(p.cp);
    if (p.empresa   !== undefined) hoja.getRange(filaIdx, 11).setValue(p.empresa);
    if (p.nota      !== undefined) hoja.getRange(filaIdx, 12).setValue(p.nota);
  }
}

// ════════════════════════════════════════════════════════════
// HELPER JSON
// ════════════════════════════════════════════════════════════

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ════════════════════════════════════════════════════════════
// ADMIN: DIAGNÓSTICOS — nuevo manual desde panel
// ════════════════════════════════════════════════════════════

function admin_nuevo_diag_manual(p) {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_DIAG);
  asegurarColumnasDiag();

  var diagNum = generarDiagNumServidor();
  var fecha   = new Date().toLocaleString("es-AR");
  var sintomaEquipo = (p.equipo && p.sintoma && p.equipo !== p.sintoma)
    ? String(p.equipo) + " / " + String(p.sintoma)
    : String(p.sintoma || p.equipo || "");

  var cab    = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
  var colMap = {};
  cab.forEach(function(col, idx) { if (col) colMap[String(col).trim()] = idx + 1; });

  var newRow = hoja.getLastRow() + 1;
  function setC(cn, v) { var c = colMap[cn]; if (c) hoja.getRange(newRow, c).setValue(v || ""); }

  setC("Nº Diagnóstico",  diagNum);
  setC("Fecha",            fecha);
  setC("Nombre",           p.nombre    || "");
  setC("Email",            p.email     || "");
  setC("Servicio",         p.servicio  || "");
  setC("Síntoma / Equipo", sintomaEquipo);
  setC("Resumen",          p.diagnostico || p.sintoma || "");
  setC("Severidad",        p.severidad || "media");
  setC("Estado",           p.estado    || "nuevo");
  setC("Técnico",          p.tecnico   || "");
  setC("Presupuesto",      p.presupuesto || "");
  setC("Notas Admin",      p.notas     || "");
  setC("Categoria",        p.categoria || "");
  setC("Canal",            p.canal     || "");

  if (p.email) actualizarCliente({ email: p.email, nombre: p.nombre, diagNum: diagNum, fecha: fecha });
  return jsonResponse({ ok: true, diagNum: diagNum });
}

// ════════════════════════════════════════════════════════════
// ADMIN: CITAS — [FIX v4.1] fecha/hora se guardan como string
// ════════════════════════════════════════════════════════════

function getSheetCitas() {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_CITAS);
  if (!hoja) {
    hoja = ss.insertSheet(SHEET_CITAS);
    hoja.appendRow(["Fecha","Hora","Nombre","Teléfono","Email","Dirección","Servicio","Estado","N° Diagnóstico","Notas"]);
    hoja.getRange(1,1,1,10).setFontWeight("bold").setBackground("#1a3a5c").setFontColor("white");
    // Formatear columnas Fecha y Hora como texto para evitar conversión automática de Sheets
    hoja.getRange("A:A").setNumberFormat("@");
    hoja.getRange("B:B").setNumberFormat("@");
  }
  return hoja;
}

function obtenerTodasLasCitas() {
  var hoja  = getSheetCitas();
  var datos = hoja.getDataRange().getValues();
  var res   = [];
  for (var i = 1; i < datos.length; i++) {
    var r = datos[i];
    if (r.some(function(c){ return c !== ""; })) {
      // [FIX v4.1] serializar fecha/hora correctamente (evitar objeto Date de Sheets)
      var fechaStr = r[0] instanceof Date
        ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "dd/MM/yyyy")
        : String(r[0] || "");
      var horaStr  = r[1] instanceof Date
        ? Utilities.formatDate(r[1], Session.getScriptTimeZone(), "HH:mm")
        : String(r[1] || "");
      res.push({
        rowIndex: i - 1,
        fecha:    fechaStr,
        hora:     horaStr,
        nombre:   String(r[2] || ""),
        telefono: String(r[3] || ""),
        email:    String(r[4] || ""),
        direccion:String(r[5] || ""),
        servicio: String(r[6] || ""),
        estado:   String(r[7] || "pendiente"),
        diagNum:  String(r[8] || ""),
        notas:    String(r[9] || "")
      });
    }
  }
  return res;
}

function admin_nueva_cita(p) {
  var hoja = getSheetCitas();
  hoja.appendRow([
    p.fecha || "", p.hora || "", p.nombre || "", p.telefono || "",
    p.email || "", p.direccion || "", p.servicio || "",
    p.estado || "pendiente", p.diagNum || "", p.notas || ""
  ]);
  return jsonResponse({ ok: true, message: "Cita creada" });
}

function admin_editar_cita(p) {
  var rowIndex = parseInt(p.rowIndex);
  if (isNaN(rowIndex) || rowIndex < 0) return jsonResponse({ ok: false, error: "rowIndex inválido" });
  var hoja      = getSheetCitas();
  var filaSheet = rowIndex + 2;
  if (filaSheet > hoja.getLastRow()) return jsonResponse({ ok: false, error: "Fila no existe" });
  var cols = { fecha:1, hora:2, nombre:3, telefono:4, email:5, direccion:6, servicio:7, estado:8, diagNum:9, notas:10 };
  function setVal(col, val) { if (val !== undefined && val !== null) hoja.getRange(filaSheet, col).setValue(val); }
  setVal(cols.fecha, p.fecha);       setVal(cols.hora,     p.hora);
  setVal(cols.nombre, p.nombre);     setVal(cols.telefono, p.telefono);
  setVal(cols.email, p.email);       setVal(cols.direccion,p.direccion);
  setVal(cols.servicio, p.servicio); setVal(cols.estado,   p.estado);
  setVal(cols.diagNum, p.diagNum);   setVal(cols.notas,    p.notas);
  return jsonResponse({ ok: true, updated: filaSheet });
}

// ════════════════════════════════════════════════════════════
// ADMIN: LLAMADOS
// ════════════════════════════════════════════════════════════

function getSheetLlamados() {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_LLAMADOS);
  if (!hoja) {
    hoja = ss.insertSheet(SHEET_LLAMADOS);
    hoja.appendRow(["Fecha","Hora","Tipo","Nombre","Contacto","Notas"]);
    hoja.getRange(1,1,1,6).setFontWeight("bold").setBackground("#1a3a5c").setFontColor("white");
  }
  return hoja;
}

function obtenerTodosLosLlamados() {
  var hoja  = getSheetLlamados();
  var datos = hoja.getDataRange().getValues();
  var res   = [];
  for (var i = 1; i < datos.length; i++) {
    var r = datos[i];
    if (r.some(function(c){ return c !== ""; })) {
      res.push({
        rowIndex: i - 1,
        fecha:    String(r[0] || ""),
        hora:     String(r[1] || ""),
        tipo:     String(r[2] || "llamado"),
        nombre:   String(r[3] || ""),
        contacto: String(r[4] || ""),
        notas:    String(r[5] || "")
      });
    }
  }
  return res.reverse();
}

function admin_nuevo_llamado(p) {
  var hoja = getSheetLlamados();
  hoja.appendRow([
    p.fecha    || new Date().toLocaleDateString("es-AR"),
    p.hora     || new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
    p.tipo     || "llamado",
    p.nombre   || "",
    p.contacto || "",
    p.notas    || ""
  ]);
  return jsonResponse({ ok: true, message: "Llamado registrado" });
}

// ════════════════════════════════════════════════════════════
// v4.3 — ADMIN: DOCUMENTOS (Presupuestos / Hojas de Trabajo / Remitos)
// ════════════════════════════════════════════════════════════

function getHojaCorrelativos() {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_CORRELATIVOS);
  if (!hoja) {
    hoja = ss.insertSheet(SHEET_CORRELATIVOS);
    hoja.appendRow(["tipo_fecha", "ultimo_numero"]);
    hoja.getRange(1,1,1,2).setFontWeight("bold").setBackground("#1a3a5c").setFontColor("white");
  }
  return hoja;
}

function getHojaDocumentos() {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_DOCUMENTOS);
  if (!hoja) {
    hoja = ss.insertSheet(SHEET_DOCUMENTOS);
    hoja.appendRow([
      "Numero","Tipo","Fecha","Cliente Nombre","Cliente Telefono","Cliente Email",
      "Cliente Direccion","Equipo","Diagnostico","Items","Subtotal","IVA","Total",
      "Observaciones","Validez","Creado en"
    ]);
    hoja.getRange(1,1,1,16).setFontWeight("bold").setBackground("#1a3a5c").setFontColor("white");
  }
  return hoja;
}

// GET ?action=siguiente_numero_doc&tipo=presupuesto&fecha=02092026&peek=1
// peek=1 → solo consulta el próximo número, no lo consume
// peek=0 (o ausente en el flujo de guardado) → reserva y consume el número
function obtenerSiguienteNumeroDoc(p) {
  var tipo  = p.tipo || "documento";
  var fecha = p.fecha || getFechaHoyDDMMYYYY();
  var peek  = p.peek === "1";

  var hoja = getHojaCorrelativos();
  var key  = tipo + "_" + fecha;
  var datos = hoja.getDataRange().getValues();

  var filaIdx = -1;
  var ultimo  = 0;
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]) === key) { filaIdx = i + 1; ultimo = Number(datos[i][1]) || 0; break; }
  }

  var siguiente = ultimo + 1;

  if (!peek) {
    if (filaIdx === -1) hoja.appendRow([key, siguiente]);
    else hoja.getRange(filaIdx, 2).setValue(siguiente);
  }

  return { ok: true, siguiente: siguiente };
}

function getFechaHoyDDMMYYYY() {
  var h  = new Date();
  var dd = String(h.getDate()).padStart(2, "0");
  var mm = String(h.getMonth() + 1).padStart(2, "0");
  var aa = h.getFullYear();
  return dd + mm + aa;
}

// POST action=guardar_documento — persiste el documento en el sheet "Documentos"
function admin_guardar_documento(p) {
  var hoja = getHojaDocumentos();

  var cliente = {};
  var equipo  = {};
  try { cliente = JSON.parse(p.cliente || "{}"); } catch (err) {}
  try { equipo  = JSON.parse(p.equipo  || "{}"); } catch (err) {}

  hoja.appendRow([
    p.numero || "",
    p.tipo || "",
    p.fecha || "",
    cliente.nombre    || "",
    cliente.telefono  || "",
    cliente.email     || "",
    cliente.direccion || "",
    JSON.stringify(equipo),
    p.diagnostico || "",
    p.items || "[]",
    p.subtotal || 0,
    p.iva || 0,
    p.total || 0,
    p.observaciones || "",
    p.validez || "",
    new Date().toLocaleString("es-AR")
  ]);

  return jsonResponse({ ok: true });
}

// POST action=actualizar_documento — actualiza un documento existente (por Numero), sin consumir correlativo nuevo
function admin_actualizar_documento(p) {
  var hoja = getHojaDocumentos();
  var datos = hoja.getDataRange().getValues();
  var cab = datos[0];
  var colNumero = cab.indexOf("Numero");
  var filaSheet = -1;
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][colNumero]) === String(p.numero)) { filaSheet = i + 1; break; }
  }
  if (filaSheet === -1) {
    // No existía (por ejemplo, se editó un doc que sólo estaba guardado localmente): lo insertamos
    return admin_guardar_documento(p);
  }

  var cliente = {};
  var equipo  = {};
  try { cliente = JSON.parse(p.cliente || "{}"); } catch (err) {}
  try { equipo  = JSON.parse(p.equipo  || "{}"); } catch (err) {}

  var colMap = {};
  cab.forEach(function(c, idx) { colMap[c] = idx + 1; });
  function setC(nombre, val) { if (colMap[nombre]) hoja.getRange(filaSheet, colMap[nombre]).setValue(val); }

  setC("Tipo", p.tipo || "");
  setC("Fecha", p.fecha || "");
  setC("Cliente Nombre", cliente.nombre || "");
  setC("Cliente Telefono", cliente.telefono || "");
  setC("Cliente Email", cliente.email || "");
  setC("Cliente Direccion", cliente.direccion || "");
  setC("Equipo", JSON.stringify(equipo));
  setC("Diagnostico", p.diagnostico || "");
  setC("Items", p.items || "[]");
  setC("Subtotal", p.subtotal || 0);
  setC("IVA", p.iva || 0);
  setC("Total", p.total || 0);
  setC("Observaciones", p.observaciones || "");
  setC("Validez", p.validez || "");

  return jsonResponse({ ok: true, actualizado: p.numero });
}

// POST action=eliminar_documento — borra un documento por Numero
function admin_eliminar_documento(p) {
  var hoja = getHojaDocumentos();
  var datos = hoja.getDataRange().getValues();
  var cab = datos[0];
  var colNumero = cab.indexOf("Numero");
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][colNumero]) === String(p.numero)) {
      hoja.deleteRow(i + 1);
      return jsonResponse({ ok: true, eliminado: p.numero });
    }
  }
  return jsonResponse({ ok: false, error: "No se encontró el documento " + p.numero });
}

// GET action=listar_documentos&email=... (email opcional, filtra por Cliente Email)
function listar_documentos(p) {
  var hoja = getHojaDocumentos();
  var datos = hoja.getDataRange().getValues();
  if (datos.length < 2) return { ok: true, documentos: [] };
  var cab = datos[0];
  var emailFiltro = (p.email || "").toLowerCase().trim();
  var colEmail = cab.indexOf("Cliente Email");

  var res = [];
  for (var i = 1; i < datos.length; i++) {
    var fila = datos[i];
    if (emailFiltro && String(fila[colEmail] || "").toLowerCase().trim() !== emailFiltro) continue;
    var obj = {};
    cab.forEach(function(c, idx) { obj[c] = fila[idx]; });
    res.push(obj);
  }
  return { ok: true, documentos: res.reverse() };
}

// GET action=listar_clientes_completo — datos completos desde el sheet "Clientes" (nombre, telefono, direccion, etc.)
function listar_clientes_completo() {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName(SHEET_CLIENTES);
  if (!hoja) return { ok: true, clientes: [] };
  var datos = hoja.getDataRange().getValues();
  if (datos.length < 2) return { ok: true, clientes: [] };
  var cab = datos[0];
  var res = [];
  for (var i = 1; i < datos.length; i++) {
    var fila = datos[i];
    if (!fila[0]) continue; // sin email, se ignora
    var obj = {};
    cab.forEach(function(c, idx) { obj[c] = fila[idx]; });
    res.push(obj);
  }
  return { ok: true, clientes: res };
}

// POST action=registro_cliente — formulario público de inscripción (login.html, pestaña Registrarme)
// Obligatorios: nombre, telefono, email. El resto es opcional.
// Crea/actualiza la fila en SHEET_CLIENTES y agrega el email a Accesos > Clientes,
// para que al iniciar sesión con Google con ese mismo email ya quede reconocido y con el perfil completo.
function registro_cliente(p) {
  var email = (p.email || "").toLowerCase().trim();
  var nombre = (p.nombre || "").trim();
  var telefono = (p.telefono || "").trim();

  if (!email || !nombre || !telefono) {
    return jsonResponse({ ok: false, error: "Nombre, teléfono y email son obligatorios" });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ ok: false, error: "Email inválido" });
  }
  // v4.6: 30 altas por hora en total. Frena que un script llene las hojas
  // Clientes y Accesos con miles de filas falsas; un negocio de este tamaño
  // no recibe 30 registros reales en una hora.
  if (!dentroDelLimite_("registro_global", 30, 3600)) {
    return jsonResponse({ ok: false, error: "Demasiados registros. Probá en un rato." });
  }

  // v4.6: el alta es pública (formulario de login.html, sin cuenta de
  // Google), así que no puede modificar a un cliente que ya existe: antes,
  // con sólo saber su email, cualquiera le cambiaba teléfono y dirección.
  // Si el email ya está no se toca nada. La respuesta es la misma que en un
  // alta nueva a propósito: un mensaje distinto ("ya registrado") dejaría
  // averiguar quién es cliente probando emails.
  // Opción descartada: pedir el token de Google en el formulario. Habría
  // que rehacer el registro en login.html, y el portal ya deja editar los
  // datos propios con la cuenta de Google, que es donde corresponde.
  if (clienteExiste_(email)) return jsonResponse({ ok: true });

  // v4.6: textoSeguro_ por la misma razón que en el chatbot (fórmulas y
  // tamaño): es un formulario público que escribe directo en la hoja.
  actualizarPerfilCompleto({
    email: email,
    nombre: textoSeguro_(nombre, 200),
    telefono: textoSeguro_(telefono, 50),
    direccion: textoSeguro_(p.direccion || "", 300),
    localidad: textoSeguro_(p.localidad || "", 100),
    cp: textoSeguro_(p.cp || "", 20),
    empresa: textoSeguro_(p.empresa || "", 200),
    nota: textoSeguro_(p.nota || "", 1000)
  });

  var busq = buscarEnAccesos('cliente', email);
  if (!busq.encontrado) getHojaAccesos('cliente').appendRow([textoSeguro_(nombre, 200), email]);

  return jsonResponse({ ok: true });
}
