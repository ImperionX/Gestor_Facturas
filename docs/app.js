import { DB, hoyIso } from "./db.js";

const $ = (id) => document.getElementById(id);

const form = $("form-factura");
const tbody = $("tbody-facturas");

let cacheFacturas = [];
let esEditor = false;
let formAbierto = false;

function abrirForm(abrir) {
  formAbierto = abrir;
  form.hidden = !(esEditor && abrir);
  $("btn-nueva").hidden = !esEditor || abrir;
}

function mostrarVista() {
  const vista = location.hash === "#facturas" ? "facturas" : "inicio";
  for (const v of ["inicio", "facturas"]) {
    $(`vista-${v}`).hidden = v !== vista;
    $(`tab-${v}`).classList.toggle("activa", v === vista);
  }
}

function llenarLista(id, facturas, vacio) {
  const items = facturas.map((f) => {
    const li = document.createElement("li");
    const nombre = document.createElement("span");
    nombre.textContent = `${f.servicio} · ${f.fecha_vencimiento}`;
    const monto = document.createElement("strong");
    monto.textContent = fmtMonto(f.monto);
    li.append(nombre, monto);
    return li;
  });
  if (!items.length) {
    const li = document.createElement("li");
    li.className = "vacio";
    li.textContent = vacio;
    items.push(li);
  }
  $(id).replaceChildren(...items);
}

const nombreMes = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" });

// El mes actual y los 11 siguientes; al abrir queda elegido el mes siguiente
function cargarMeses() {
  const select = $("inicio-mes");
  const [anio, mes] = hoyIso().split("-").map(Number);
  const opciones = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(anio, mes - 1 + i, 1);
    const valor = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const texto = nombreMes.format(d);
    return new Option(texto[0].toUpperCase() + texto.slice(1), valor);
  });
  const elegido = opciones.some((o) => o.value === select.value) ? select.value : opciones[1].value;
  select.replaceChildren(...opciones);
  select.value = elegido;
}

function renderMes() {
  const mes = $("inicio-mes").value;
  const lista = cacheFacturas
    .filter((f) => !f.fecha_pago && f.fecha_vencimiento.startsWith(mes))
    .sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento));
  $("inicio-mes-total").textContent = `Total: ${fmtMonto(lista.reduce((t, f) => t + (Number(f.monto) || 0), 0))}`;
  llenarLista("lista-mes", lista, "No hay pendientes cargados para ese mes.");
}

// Resumen del mes actual y avisos, sin depender de los filtros
function renderInicio() {
  const hoy = new Date(hoyIso() + "T00:00:00");
  const mesActual = hoyIso().slice(0, 7);
  const ordenadas = [...cacheFacturas].sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento));
  const conEstado = (key) => ordenadas.filter((f) => estadoFactura(f, hoy).key === key);
  const sumar = (lista) => lista.reduce((t, f) => t + (Number(f.monto) || 0), 0);
  const delMes = ordenadas.filter((f) => f.periodo === mesActual);
  const vencidas = conEstado("vencido");

  $("inicio-pendiente").textContent = fmtMonto(sumar(delMes.filter((f) => !f.fecha_pago)));
  $("inicio-pagado").textContent = fmtMonto(sumar(delMes.filter((f) => f.fecha_pago)));
  $("inicio-vencidas").textContent = String(vencidas.length);
  llenarLista("lista-vencidas", vencidas, "No hay facturas vencidas.");
  llenarLista("lista-por-vencer", conEstado("por-vencer"), "Nada por vencer.");
  cargarMeses();
  renderMes();
}

const formatoMonto = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

function estadoFactura(f, hoy) {
  if (f.fecha_pago) return { key: "pagado", label: "Pagado" };
  const venc = new Date(f.fecha_vencimiento + "T00:00:00");
  const diffDias = Math.round((venc - hoy) / 86400000);
  if (diffDias < 0) return { key: "vencido", label: "Vencido" };
  if (diffDias <= 5) return { key: "por-vencer", label: `Vence en ${diffDias}d` };
  return { key: "pendiente", label: "Pendiente" };
}

function fmtMonto(n) {
  return formatoMonto.format(n || 0);
}

function limpiarForm() {
  form.reset();
  $("factura-id").value = "";
  const anio = $("filtro-anio").value;
  const mes = $("filtro-mes").value;
  $("periodo").value = anio && mes ? `${anio}-${mes}` : hoyIso().slice(0, 7);
  $("btn-guardar").textContent = "Guardar factura";
}

function crearCeldaTexto(texto) {
  const td = document.createElement("td");
  td.textContent = texto;
  return td;
}

// Arma la lista de años con los que tienen facturas, más el actual
function cargarAnios() {
  const select = $("filtro-anio");
  const elegido = select.value;
  const anios = new Set(cacheFacturas.map((f) => f.periodo.slice(0, 4)));
  anios.add(hoyIso().slice(0, 4));
  if (elegido) anios.add(elegido);
  select.replaceChildren(
    new Option("Todos los años", ""),
    ...[...anios].sort().reverse().map((a) => new Option(a, a))
  );
  select.value = elegido;
}

// Minúsculas y sin acentos, para comparar al buscar
const normalizar = (t) => String(t).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function render() {
  const buscado = normalizar($("filtro-servicio").value.trim());
  const anioSel = $("filtro-anio").value;
  const mesSel = $("filtro-mes").value;
  const estadoSel = $("filtro-estado").value;
  const minimo = $("filtro-min").value === "" ? 0 : Number($("filtro-min").value);
  const maximo = $("filtro-max").value === "" ? Infinity : Number($("filtro-max").value);

  const esDelPeriodo = (f) =>
    (!anioSel || f.periodo.slice(0, 4) === anioSel) &&
    (!mesSel || f.periodo.slice(5, 7) === mesSel);
  // El estado se calcula una sola vez por factura
  const hoy = new Date(hoyIso() + "T00:00:00");
  // Las vencidas sin pagar se muestran siempre, sin importar el período elegido
  const visibles = cacheFacturas
    .filter((f) => normalizar(f.servicio).includes(buscado))
    .filter((f) => Number(f.monto) >= minimo && Number(f.monto) <= maximo)
    .map((f) => ({ f, est: estadoFactura(f, hoy) }))
    .filter(({ f, est }) => esDelPeriodo(f) || est.key === "vencido");

  let pendiente = 0;
  let pagado = 0;
  let vencidas = 0;

  for (const { f, est } of visibles) {
    if (est.key === "vencido") vencidas += 1;
    if (!esDelPeriodo(f)) continue;
    if (f.fecha_pago) pagado += Number(f.monto) || 0;
    else pendiente += Number(f.monto) || 0;
  }

  $("sum-pendiente").textContent = fmtMonto(pendiente);
  $("sum-pagado").textContent = fmtMonto(pagado);
  $("sum-vencidas").textContent = String(vencidas);

  const filtradas = visibles
    .filter(({ est }) => {
      if (estadoSel === "todos") return true;
      if (estadoSel === "pendientes") return est.key !== "pagado";
      return est.key === estadoSel;
    })
    .sort((a, b) => a.f.fecha_vencimiento.localeCompare(b.f.fecha_vencimiento));

  tbody.replaceChildren();

  for (const { f, est } of filtradas) {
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
        await ejecutar(() => DB.marcarPagada(f.id, hoyIso()));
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
      abrirForm(true);
      form.scrollIntoView({ behavior: "smooth" });
    });
    acc.appendChild(btnEditar);

    const btnBorrar = document.createElement("button");
    btnBorrar.type = "button";
    btnBorrar.className = "danger";
    btnBorrar.textContent = "Borrar";
    btnBorrar.addEventListener("click", async () => {
      if (!confirm(`¿Borrar "${f.servicio}" (vence ${f.fecha_vencimiento})? No se puede deshacer.`)) return;
      const ok = await ejecutar(() => DB.eliminarFactura(f.id));
      if (ok && $("factura-id").value === f.id) {
        limpiarForm();
        abrirForm(false);
      }
    });
    acc.appendChild(btnBorrar);

    tdAcc.appendChild(acc);
    tr.appendChild(tdAcc);
    tbody.appendChild(tr);
  }
}

function mostrarIngreso(visible) {
  $("form-ingreso").hidden = !visible;
  $("app").hidden = visible;
  $("acciones-header").hidden = visible;
}

function manejarError(err) {
  if (err.sinSesion) {
    cacheFacturas = [];
    tbody.replaceChildren();
    mostrarIngreso(true);
  }
  alert(err.message);
}

async function cargar() {
  if (!DB.haySesion()) return mostrarIngreso(true);
  try {
    const { facturas, editor, offline, fecha } = await DB.obtenerDatos();
    cacheFacturas = facturas;
    mostrarIngreso(false);
    esEditor = editor;
    abrirForm(formAbierto);
    $("btn-importar").hidden = !editor;
    document.body.classList.toggle("solo-lectura", !editor);
    $("aviso").hidden = !offline;
    $("aviso").textContent = offline ? `Sin conexión: datos del ${new Date(fecha).toLocaleString("es-AR")}` : "";
    cargarAnios();
    render();
    renderInicio();
  } catch (err) {
    mostrarIngreso(false);
    esEditor = false;
    abrirForm(false);
    manejarError(err);
  }
}

// Ejecuta un cambio, avisa si falla y vuelve a leer los datos
async function ejecutar(accion) {
  try {
    await accion();
    await cargar();
    return true;
  } catch (err) {
    manejarError(err);
    return false;
  }
}

$("form-ingreso").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await DB.ingresar($("email").value.trim(), $("password").value);
    $("password").value = "";
    await cargar();
  } catch (err) {
    alert(`No se pudo ingresar. ${err.message}`);
  }
});

$("btn-salir").addEventListener("click", async () => {
  await DB.salir();
  cacheFacturas = [];
  tbody.replaceChildren();
  mostrarIngreso(true);
});

// Al volver a la app o recuperar la conexión, se actualizan los datos
document.addEventListener("visibilitychange", () => { if (!document.hidden && DB.haySesion()) cargar(); });
window.addEventListener("online", () => { if (DB.haySesion()) cargar(); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const ok = await ejecutar(() => DB.guardarFactura({
    id: $("factura-id").value || undefined,
    servicio: $("servicio").value,
    categoria: $("categoria").value,
    monto: $("monto").value,
    fecha_vencimiento: $("fecha-vencimiento").value,
    periodo: $("periodo").value,
    fecha_pago: $("fecha-pago").value || null,
    metodo_pago: $("metodo-pago").value,
    notas: $("notas").value
  }));
  if (ok) {
    limpiarForm();
    abrirForm(false);
  }
});

$("btn-cancelar").addEventListener("click", () => {
  limpiarForm();
  abrirForm(false);
});
$("btn-nueva").addEventListener("click", () => {
  limpiarForm();
  abrirForm(true);
});
window.addEventListener("hashchange", mostrarVista);
$("inicio-mes").addEventListener("change", renderMes);
$("filtro-servicio").addEventListener("input", render);
$("filtro-min").addEventListener("input", render);
$("filtro-max").addEventListener("input", render);
$("filtro-anio").addEventListener("change", render);
$("filtro-mes").addEventListener("change", render);
$("btn-ver-todo").addEventListener("click", () => {
  $("filtro-servicio").value = "";
  $("filtro-min").value = "";
  $("filtro-max").value = "";
  $("filtro-anio").value = "";
  $("filtro-mes").value = "";
  $("filtro-estado").value = "todos";
  render();
});
$("filtro-estado").addEventListener("change", render);

$("btn-exportar").addEventListener("click", async () => {
  let json;
  try {
    json = await DB.exportarJson();
  } catch (err) {
    return manejarError(err);
  }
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
  try {
    const lista = DB.leerJson(await file.text());
    const ids = new Set((await DB.obtenerFacturas()).map((f) => f.id));
    const repetidas = lista.filter((f) => ids.has(f.id)).length;
    if (repetidas && !confirm(`${repetidas} factura(s) ya existen y se van a sobrescribir con las del archivo. ¿Continuar?`)) return;
    await DB.importar(lista);
    await cargar();
    alert(`Se importaron ${lista.length} factura(s).`);
  } catch (err) {
    alert(`No se importó nada. ${err.message}`);
  } finally {
    e.target.value = "";
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// Al abrir: mes y año actuales
cargarAnios();
$("filtro-anio").value = hoyIso().slice(0, 4);
$("filtro-mes").value = hoyIso().slice(5, 7);
limpiarForm();
mostrarVista();
cargar();
