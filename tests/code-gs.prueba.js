// Prueba de seguridad de Code.gs (Apps Script) con un entorno simulado.
//
// Por qué existe: Code.gs no se puede correr fuera de Google y se publica a
// mano desde el editor de Apps Script. Esta prueba carga el archivo en Node
// con dobles de SpreadsheetApp, CacheService, UrlFetchApp, etc., y comprueba
// las reglas de acceso de la v4.6 y v4.7 (16/12/2026): qué responde sin token, con
// token de cliente y con token de admin, que el alta pública no pise datos y
// que los límites de pedidos y de correos corten.
//
// Por qué un simulador y no pruebas contra producción: probar en vivo
// implica leer o escribir datos reales de clientes y mandar correos.
//
// Cómo correrla (desde la raíz del repo):
//   node tests/code-gs.prueba.js Code.gs
// Sale con código 1 si alguna regla falla. Correrla antes de pegar una
// versión nueva de Code.gs en el editor de Google.
//
// Lo que NO cubre: PDF, Drive y correo reales (se reemplazan por dobles), el
// archivo del portal (portalGet_/portalPost_), que no está en el repo, ni la
// validación real de tokens (Google la hace en tokeninfo).

const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(process.argv[2], 'utf8');

const hojas = {
  'Clientes': [['Email','Nombre','x','x','x','x','Tel','Dir','Loc','CP','Emp','Nota'],
               ['ana@ejemplo.com','Ana','',0,'','','111','Calle 1','','','','']],
  'Diagnósticos': [['Nº Diagnóstico','Fecha','Nombre','Email'],
                   ['DIAG-161226-0001','16/12/2026','Ana Pérez','ana@ejemplo.com']],
  'Contador': [['fecha','n']],
};
function hoja(n){ hojas[n] = hojas[n] || [['h']]; const d = hojas[n];
  return { getDataRange:()=>({getValues:()=>d}), appendRow:r=>d.push(r),
    getRange:(f,c,nf,nc)=>({setValue:v=>{d[f-1][c-1]=v;},
      getValues:()=> nf ? d.slice(f-1, f-1+nf).map(x=>x.slice(c-1, c-1+(nc||1))) : [d[0]],
      setValues:vs=>vs.forEach((x,i)=>{ d[f-1+i] = x.slice(); })}),
    getLastRow:()=>d.length, clearContents(){ d.length = 0; d.push([]); },
    getLastColumn:()=>d[0].length, getName:()=>n, insertColumnAfter(){}, getMaxColumns:()=>d[0].length }; }
const libro = { getSheetByName: hoja, insertSheet: hoja, getName:()=>'libro' };
const cache = {};
let correos = 0, llamadasGoogle = 0;
const tokens = { 'TOK_ANA': 'ana@ejemplo.com', 'TOK_ADMIN': 'soportecyclops@gmail.com', 'TOK_BETO': 'beto@ejemplo.com' };
const ahora = Math.floor(Date.now()/1000);
const ctx = {
  console, Logger: { log(){} }, Date, JSON, Math, String, Number, Object, Array, RegExp, parseInt,
  CacheService: { getScriptCache: () => ({ get:k=>cache[k]||null, put:(k,v)=>{cache[k]=v;} }) },
  Utilities: { computeDigest:(a,s)=>[...Buffer.from(s)], base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url'), DigestAlgorithm:{SHA_256:1} },
  UrlFetchApp: { fetch: (url) => { llamadasGoogle++; const t = decodeURIComponent(url.split('id_token=')[1]);
    const email = tokens[t];
    if (!email) return { getResponseCode:()=>400, getContentText:()=>'{}' };
    return { getResponseCode:()=>200, getContentText:()=>JSON.stringify({ aud:'554493281183-kq61svbdeh0t0gmrbdrokqn7t87jvsa7.apps.googleusercontent.com', iss:'https://accounts.google.com', email_verified:'true', email, exp: String(ahora+3600) }) }; } },
  SpreadsheetApp: { getActiveSpreadsheet:()=>libro, openById:()=>libro },
  ContentService: { createTextOutput: t => ({ setMimeType(){ return { _t:t, getContent:()=>t }; } }), MimeType:{JSON:1} },
  DriveApp: {}, MailApp: { sendEmail(){ correos++; } }, GmailApp: { sendEmail(){ correos++; } },
};
vm.createContext(ctx);
vm.runInContext(src, ctx);
// Funciones que tocan Drive/PDF/correo reales: se reemplazan por dobles.
vm.runInContext(`
  portalGet_ = function(){ return null; }; portalPost_ = function(){ return null; };
  generarPDFBlob = function(){ return { blob: {}, url: 'u' }; };
  enviarEmailCliente = function(){ MailApp.sendEmail(); };
  guardarDiagnostico = function(){}; actualizarCliente = function(){};
  buscarEnAccesos = function(t,e){ return { encontrado: t === 'cliente' && e === 'ana@ejemplo.com' }; };
  getHojaAccesos = function(){ return { appendRow(){} }; };
`, ctx);

const r = x => JSON.parse(x._t);
const get = p => r(ctx.doGet({ parameter: p }));
const post = (p, payload) => r(ctx.doPost({ parameter: p || {}, postData: payload ? { contents: JSON.stringify(payload) } : undefined }));
let ok = 0, fallas = 0;
function check(nombre, cond, extra){ cond ? ok++ : fallas++; console.log((cond?'OK   ':'FALLA') + ' ' + nombre + (extra? '  ' + JSON.stringify(extra):'')); }

let x;
x = get({ action:'verificar_acceso', email:'ana@ejemplo.com' });
check('verificar_acceso sin token: rechaza', x.ok === false && x.rol === 'ninguno', x);
x = get({ action:'verificar_acceso', credential:'TOK_ANA' });
check('verificar_acceso con token de cliente: rol cliente', x.ok && x.rol === 'cliente', x);
x = get({ action:'verificar_acceso', credential:'TOK_ADMIN' });
check('verificar_acceso con token de admin: rol admin', x.ok && x.rol === 'admin', x);
x = get({ action:'verificar_acceso', credential:'TOK_ANA', email:'soportecyclops@gmail.com' });
check('verificar_acceso ignora el email del parámetro', x.rol === 'cliente', x);
x = get({ action:'verificar_acceso', credential:'TOK_FALSO' });
check('verificar_acceso con token inválido: rechaza', x.ok === false, x);

for (const a of ['diags_por_email','buscar_diag','ultimo_num','get_all_diags']) {
  x = ctx.doGet({ parameter: { action:a, email:'ana@ejemplo.com', diagNum:'DIAG-161226-0001' } });
  const txt = x && x._t || '';
  check('acción retirada ' + a + ' no devuelve datos', !/ana@ejemplo|Ana P/.test(txt), txt.slice(0,80));
}
x = get({ action:'admin_todos_diags' });
check('admin_todos_diags sin token: rechaza', x.ok === false, x);
x = get({ action:'admin_todos_diags', credential:'TOK_ANA' });
check('admin_todos_diags con token de cliente: rechaza', x.ok === false && x.error === 'no_autorizado', x);
x = get({ action:'admin_todos_diags', credential:'TOK_ADMIN' });
check('admin_todos_diags con token de admin: funciona', x.ok === true);

x = post({}, { action_type:'update_perfil', email:'ana@ejemplo.com', telefono:'666' });
check('update_perfil retirado y sin cambios', x.ok === false && hojas.Clientes[1][6] === '111', x);

x = post({ action:'registro_cliente', email:'ana@ejemplo.com', nombre:'Falsa', telefono:'999', direccion:'Otra' });
check('registro_cliente sobre email existente: no pisa datos', x.ok && hojas.Clientes[1][6] === '111' && hojas.Clientes[1][1] === 'Ana', hojas.Clientes[1]);
x = post({ action:'registro_cliente', email:'nuevo@ejemplo.com', nombre:'Nuevo', telefono:'222' });
check('registro_cliente nuevo: crea', x.ok && hojas.Clientes.some(f => f[0] === 'nuevo@ejemplo.com'));

correos = 0;
for (let i = 0; i < 5; i++) post({}, { email:'victima@ejemplo.com', nombre:'x' });
check('alta de diagnóstico: máximo 3 correos al mismo destinatario', correos === 3, { correos });
x = post({}, { email:'No provisto', nombre:'x' });
check('alta con email inválido: se guarda sin correo', x.ok === true);
let ultimo; for (let i = 0; i < 70; i++) ultimo = post({}, { email:'otro' + i + '@ejemplo.com' });
check('alta de diagnóstico: corta pasado el tope por hora', ultimo.ok === false && ultimo.error === 'demasiados_pedidos', ultimo);

// v4.6, segunda parte: limpieza de lo que manda el chatbot público
// (XSS almacenado en el panel de admin e inyección de fórmulas en Sheets).
const l = ctx.limpiarDiagPublico_({ severidad: '<img src=x onerror=alert(1)>', nombre: '=IMPORTXML("http://x","//a")',
  sintoma: 'a'.repeat(5000), pasos: ['=1+1', 'ok'], estado: 'cerrado', diagNum: 'DIAG-FALSO', extra: { a: 1 } });
check('severidad desconocida pasa a "media"', l.severidad === 'media', l.severidad);
check('fórmula neutralizada con apóstrofo', l.nombre.startsWith("'="), l.nombre.slice(0, 12));
check('texto recortado a 2000', l.sintoma.length === 2000);
check('fórmula neutralizada dentro de listas', l.pasos[0] === "'=1+1");
check('estado y número no los pone el visitante', !('estado' in l) && !('diagNum' in l));
check('objetos anidados descartados', !('extra' in l));
check('severidad válida se conserva', ctx.limpiarDiagPublico_({ severidad: 'ALTA' }).severidad === 'alta');

// v4.7: accesos rápidos del panel (lectura y guardado sólo admin; sólo http/https).
x = get({ action:'admin_accesos' });
check('admin_accesos sin token: rechaza', x.ok === false, x);
x = post({ action:'admin_guardar_accesos', accesos:'[]' });
check('admin_guardar_accesos sin token: rechaza', x.ok === false, x);
x = post({ action:'admin_guardar_accesos', credential:'TOK_ADMIN', accesos: JSON.stringify([{ titulo:'Malo', url:'javascript:alert(1)' }]) });
check('admin_guardar_accesos rechaza javascript:', x.ok === false && x.error === 'acceso_invalido', x);
x = post({ action:'admin_guardar_accesos', credential:'TOK_ADMIN', accesos: JSON.stringify([
  { titulo:'Zoho Mail', detalle:'Correo', url:'https://mail.zoho.com/zm/', icono:'fas fa-envelope', color:'azul' },
  { titulo:'=HOJA', url:'http://192.168.0.200', icono:'x" onclick="y', color:'fucsia' }]) });
check('admin_guardar_accesos guarda y limpia icono, color y fórmula', x.ok && x.accesos.length === 2 && x.accesos[1].icono === 'fas fa-link' && x.accesos[1].color === 'gris' && x.accesos[1].titulo === "'=HOJA", x);
x = get({ action:'admin_accesos', credential:'TOK_ADMIN' });
check('admin_accesos devuelve lo guardado', x.ok && x.accesos[0].url === 'https://mail.zoho.com/zm/', x);

const antes = llamadasGoogle;
get({ action:'admin_llamados', credential:'TOK_ADMIN' }); get({ action:'admin_llamados', credential:'TOK_ADMIN' });
check('token en caché: no vuelve a consultar a Google', llamadasGoogle === antes, { llamadas: llamadasGoogle - antes });
check('la caché no guarda el token en texto plano', !Object.keys(cache).some(k => k.includes('TOK_')));

console.log(`\n${ok} OK, ${fallas} fallas`);
process.exit(fallas ? 1 : 0);
