const SUPABASE_URL = "https://wyvplccppsjnsbhalrvz.supabase.co";
// Clave pública: los permisos los controla la base de datos (RLS)
const SUPABASE_KEY = "sb_publishable__d8RabyHi1_-nhPeBdFeig_7uX4yuwu";
const CLAVE_SESION = "facturas_sesion";
const CLAVE_COPIA = "facturas_copia";

function esFecha(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
}


// Fecha local YYYY-MM-DD (toISOString() devuelve la fecha en UTC)
export function hoyIso() {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}


const leerLocal = (clave) => {
  try { return JSON.parse(localStorage.getItem(clave)); } catch { return null; }
};
const guardarLocal = (clave, valor) => localStorage.setItem(clave, JSON.stringify(valor));

function borrarSesion() {
  localStorage.removeItem(CLAVE_SESION);
  localStorage.removeItem(CLAVE_COPIA);
}

function errorSesion() {
  return Object.assign(new Error("La sesión venció. Volvé a ingresar."), { sinSesion: true });
}

async function pedir(ruta, { method = "GET", body, token, prefer } = {}) {
  const headers = { apikey: SUPABASE_KEY };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  let res;
  try {
    res = await fetch(SUPABASE_URL + ruta, { method, headers, body: body && JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error("Sin conexión con el servidor."), { sinRed: true });
  }
  const texto = await res.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { /* respuesta sin JSON */ }
  if (!res.ok) {
    const mensaje = datos?.msg || datos?.message || datos?.error_description || `Error ${res.status}`;
    throw Object.assign(new Error(mensaje), { status: res.status });
  }
  return datos;
}

function guardarSesion(s) {
  guardarLocal(CLAVE_SESION, {
    access: s.access_token,
    refresh: s.refresh_token,
    vence: Date.now() + s.expires_in * 1000
  });
}

let renovando = null;

// Devuelve un token vigente y lo renueva si está por vencer
async function token() {
  const s = leerLocal(CLAVE_SESION);
  if (!s) throw errorSesion();
  if (Date.now() < s.vence - 60000) return s.access;
  renovando ??= pedir("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh } })
    .then((nueva) => { guardarSesion(nueva); return nueva.access_token; })
    .catch((err) => {
      if ([400, 401, 403].includes(err.status)) { borrarSesion(); throw errorSesion(); }
      throw err;
    })
    .finally(() => { renovando = null; });
  return renovando;
}

const api = async (ruta, opciones = {}) => pedir(`/rest/v1/${ruta}`, { ...opciones, token: await token() });

const porId = (id) => `facturas?id=eq.${encodeURIComponent(id)}`;

const subir = (registros) =>
  api("facturas", { method: "POST", body: registros, prefer: "resolution=merge-duplicates,return=minimal" });

export const DB = {
  haySesion: () => Boolean(leerLocal(CLAVE_SESION)),

  async ingresar(email, password) {
    guardarSesion(await pedir("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } }));
  },

  async salir() {
    try {
      await pedir("/auth/v1/logout?scope=local", { method: "POST", token: await token() });
    } catch { /* sin red igual se cierra en este dispositivo */ }
    borrarSesion();
  },

  // Trae las facturas. Sin conexión devuelve la última copia guardada
  async obtenerDatos() {
    try {
      const facturas = [];
      for (;;) {
        const pagina = await api(`facturas?select=*&order=id&limit=1000&offset=${facturas.length}`);
        facturas.push(...pagina);
        if (pagina.length < 1000) break;
      }
      const editor = (await api("rpc/puede_editar", { method: "POST", body: {} })) === true;
      const datos = { facturas, editor, fecha: new Date().toISOString() };
      guardarLocal(CLAVE_COPIA, datos);
      return { ...datos, offline: false };
    } catch (err) {
      const copia = err.sinRed ? leerLocal(CLAVE_COPIA) : null;
      if (!copia) throw err;
      return { ...copia, editor: false, offline: true };
    }
  },

  async obtenerFacturas() {
    return (await this.obtenerDatos()).facturas;
  },

  async guardarFactura(factura) {
    await subir([{
      id: factura.id || crypto.randomUUID(),
      servicio: String(factura.servicio).trim(),
      categoria: factura.categoria || "Servicios",
      periodo: factura.periodo || factura.fecha_vencimiento.slice(0, 7),
      monto: Number(factura.monto),
      fecha_vencimiento: factura.fecha_vencimiento,
      fecha_pago: factura.fecha_pago || null,
      metodo_pago: factura.metodo_pago || "",
      notas: factura.notas || ""
    }]);
  },

  async marcarPagada(id, fechaPago = hoyIso()) {
    await api(porId(id), { method: "PATCH", body: { fecha_pago: fechaPago } });
  },

  async eliminarFactura(id) {
    await api(porId(id), { method: "DELETE" });
  },

  async exportarJson() {
    const facturas = await this.obtenerFacturas();
    return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), facturas }, null, 2);
  },

  // Valida todo el archivo antes de escribir: si algo está mal, no se importa nada
  leerJson(textoJson) {
    let parsed;
    try {
      parsed = JSON.parse(textoJson);
    } catch {
      throw new Error("El archivo no es un JSON válido.");
    }
    const lista = Array.isArray(parsed) ? parsed : parsed?.facturas;
    if (!Array.isArray(lista)) throw new Error("El archivo no contiene una lista de facturas.");

    return lista.map((item, i) => {
      const error = (campo) => new Error(`Registro ${i + 1}: falta o es inválido "${campo}".`);
      if (!String(item?.servicio ?? "").trim()) throw error("servicio");
      if (!esFecha(item.fecha_vencimiento)) throw error("fecha_vencimiento");
      if (item.fecha_pago && !esFecha(item.fecha_pago)) throw error("fecha_pago");
      const periodo = item.periodo || item.fecha_vencimiento.slice(0, 7);
      if (!esFecha(`${periodo}-01`)) throw error("periodo");
      const monto = Number(item.monto);
      if (!Number.isFinite(monto) || monto < 0) throw error("monto");
      return {
        id: String(item.id || crypto.randomUUID()),
        servicio: String(item.servicio).trim(),
        categoria: item.categoria || "Servicios",
        periodo,
        monto,
        fecha_vencimiento: item.fecha_vencimiento,
        fecha_pago: item.fecha_pago || null,
        metodo_pago: item.metodo_pago || "",
        notas: item.notas || ""
      };
    });
  },

  async importar(lista) {
    const unicas = [...new Map(lista.map((f) => [f.id, f])).values()];
    if (unicas.length) await subir(unicas);
  }
};
