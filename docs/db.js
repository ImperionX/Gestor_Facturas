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

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("periodo", "periodo", { unique: false });
        store.createIndex("fecha_vencimiento", "fecha_vencimiento", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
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
    const facturas = await this.obtenerFacturas();
    const actual = facturas.find((f) => f.id === id);
    if (!actual) return null;
    actual.fecha_pago = fechaPago;
    return this.guardarFactura(actual);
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

  async importarJson(textoJson, { reemplazar = false } = {}) {
    const parsed = JSON.parse(textoJson);
    const lista = Array.isArray(parsed) ? parsed : parsed.facturas;
    if (!Array.isArray(lista)) throw new Error("Formato JSON inválido.");

    const db = await openDb();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    if (reemplazar) store.clear();
    for (const item of lista) {
      if (!item || !item.servicio || !item.fecha_vencimiento) continue;
      store.put({
        id: item.id || crypto.randomUUID(),
        servicio: String(item.servicio).trim(),
        categoria: item.categoria || "Servicios",
        periodo: item.periodo || item.fecha_vencimiento.slice(0, 7),
        monto: Number(item.monto) || 0,
        fecha_vencimiento: item.fecha_vencimiento,
        fecha_pago: item.fecha_pago || null,
        metodo_pago: item.metodo_pago || "",
        notas: item.notas || ""
      });
    }
    await txDone(tx);
  }
};
