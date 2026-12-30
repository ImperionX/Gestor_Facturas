const DB_NAME = "gestor_facturas_db";
const DB_VERSION = 1;
const STORE_NAME = "facturas";

// Fecha local YYYY-MM-DD (toISOString() devuelve la fecha en UTC)
export function hoyIso() {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

function esFecha(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
}

let dbPromise = null;

// Abre la conexión una sola vez y la reutiliza
function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("periodo", "periodo", { unique: false });
        store.createIndex("fecha_vencimiento", "fecha_vencimiento", { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      db.onclose = () => { dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const DB = {
  async obtenerFacturas() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  async guardarFactura(factura) {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const registro = {
      id: factura.id || crypto.randomUUID(),
      servicio: String(factura.servicio).trim(),
      categoria: factura.categoria || "Servicios",
      periodo: factura.periodo || factura.fecha_vencimiento.slice(0, 7),
      monto: Number(factura.monto),
      fecha_vencimiento: factura.fecha_vencimiento,
      fecha_pago: factura.fecha_pago || null,
      metodo_pago: factura.metodo_pago || "",
      notas: factura.notas || ""
    };
    tx.objectStore(STORE_NAME).put(registro);
    await txDone(tx);
    return registro;
  },

  async marcarPagada(id, fechaPago = hoyIso()) {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    let actual = null;
    const req = store.get(id);
    req.onsuccess = () => {
      if (!req.result) return;
      actual = { ...req.result, fecha_pago: fechaPago };
      store.put(actual);
    };
    await txDone(tx);
    return actual;
  },

  async eliminarFactura(id) {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    await txDone(tx);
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
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const registro of lista) store.put(registro);
    await txDone(tx);
  }
};
