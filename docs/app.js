import { DB } from "./db.js";

const $ = (id) => document.getElementById(id);
const hoyIso = () => new Date().toISOString().slice(0, 10);

const form = $("form-factura");
const tbody = $("tbody-facturas");

let cacheFacturas = [];

function estadoFactura(f) {
  if (f.fecha_pago) return { key: "pagado", label: "Pagado" };
  const hoy = new Date(hoyIso() + "T00:00:00");
  const venc = new Date(f.fecha_vencimiento + "T00:00:00");
  const diffDias = Math.round((venc - hoy) / 86400000);
  if (diffDias < 0) return { key: "vencido", label: "Vencido" };
  if (diffDias <= 5) return { key: "por-vencer", label: `Vence en ${diffDias}d` };
  return { key: "pendiente", label: "Pendiente" };
}

function fmtMonto(n) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n || 0);
}

function limpiarForm() {
  form.reset();
  $("factura-id").value = "";
  $("periodo").value = $("filtro-periodo").value || hoyIso().slice(0, 7);
  $("btn-guardar").textContent = "Guardar factura";
  $("btn-cancelar").hidden = true;
}

function crearCeldaTexto(texto) {
  const td = document.createElement("td");
  td.textContent = texto;
  return td;
}

function render() {
  const periodoSel = $("filtro-periodo").value;
  const estadoSel = $("filtro-estado").value;

  const delPeriodo = periodoSel
    ? cacheFacturas.filter((f) => f.periodo === periodoSel)
    : cacheFacturas;

  let pendiente = 0;
  let pagado = 0;
  let vencidas = 0;

  for (const f of delPeriodo) {
    const est = estadoFactura(f);
    if (f.fecha_pago) pagado += Number(f.monto) || 0;
    else pendiente += Number(f.monto) || 0;
    if (est.key === "vencido") vencidas += 1;
  }

  $("sum-pendiente").textContent = fmtMonto(pendiente);
  $("sum-pagado").textContent = fmtMonto(pagado);
  $("sum-vencidas").textContent = String(vencidas);

  const filtradas = delPeriodo
    .filter((f) => {
      const est = estadoFactura(f).key;
      if (estadoSel === "todos") return true;
      if (estadoSel === "pendientes") return est !== "pagado";
      return est === estadoSel;
    })
    .sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento));

  tbody.replaceChildren();

  for (const f of filtradas) {
    const est = estadoFactura(f);
    const tr = document.createElement("tr");

    tr.appendChild(crearCeldaTexto(f.servicio));
    tr.appendChild(crearCeldaTexto(f.categoria));
    tr.appendChild(crearCeldaTexto(f.fecha_vencimiento));
    tr.appendChild(crearCeldaTexto(fmtMonto(f.monto)));

    const tdEst = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = `badge ${est.key}`;
    badge.textContent = est.label;
    tdEst.appendChild(badge);
    tr.appendChild(tdEst);

    tr.appendChild(crearCeldaTexto(f.fecha_pago || "—"));

    const tdAcc = document.createElement("td");
    const acc = document.createElement("div");
    acc.className = "actions";

    if (!f.fecha_pago) {
      const btnPagar = document.createElement("button");
      btnPagar.type = "button";
      btnPagar.className = "ok";
      btnPagar.textContent = "Pagar";
      btnPagar.addEventListener("click", async () => {
        await DB.marcarPagada(f.id, hoyIso());
        await cargar();
      });
      acc.appendChild(btnPagar);
    }

    const btnEditar = document.createElement("button");
    btnEditar.type = "button";
    btnEditar.className = "secondary";
    btnEditar.textContent = "Editar";
    btnEditar.addEventListener("click", () => {
      $("factura-id").value = f.id;
      $("servicio").value = f.servicio;
      $("categoria").value = f.categoria;
      $("monto").value = f.monto;
      $("fecha-vencimiento").value = f.fecha_vencimiento;
      $("periodo").value = f.periodo;
      $("fecha-pago").value = f.fecha_pago || "";
      $("metodo-pago").value = f.metodo_pago || "";
      $("notas").value = f.notas || "";
      $("btn-guardar").textContent = "Actualizar";
      $("btn-cancelar").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    acc.appendChild(btnEditar);

    const btnBorrar = document.createElement("button");
    btnBorrar.type = "button";
    btnBorrar.className = "danger";
    btnBorrar.textContent = "Borrar";
    btnBorrar.addEventListener("click", async () => {
      await DB.eliminarFactura(f.id);
      await cargar();
    });
    acc.appendChild(btnBorrar);

    tdAcc.appendChild(acc);
    tr.appendChild(tdAcc);
    tbody.appendChild(tr);
  }
}

async function cargar() {
  cacheFacturas = await DB.obtenerFacturas();
  render();
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  await DB.guardarFactura({
    id: $("factura-id").value || undefined,
    servicio: $("servicio").value,
    categoria: $("categoria").value,
    monto: $("monto").value,
    fecha_vencimiento: $("fecha-vencimiento").value,
    periodo: $("periodo").value,
    fecha_pago: $("fecha-pago").value || null,
    metodo_pago: $("metodo-pago").value,
    notas: $("notas").value
  });
  limpiarForm();
  await cargar();
});

$("btn-cancelar").addEventListener("click", limpiarForm);
$("filtro-periodo").addEventListener("change", render);
$("filtro-estado").addEventListener("change", render);

$("btn-exportar").addEventListener("click", async () => {
  const json = await DB.exportarJson();
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `facturas-${hoyIso()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

$("input-importar").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const texto = await file.text();
  await DB.importarJson(texto, { reemplazar: false });
  e.target.value = "";
  await cargar();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

$("filtro-periodo").value = hoyIso().slice(0, 7);
limpiarForm();
cargar();
