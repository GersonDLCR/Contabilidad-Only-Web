import { modules as M, allowed } from "./catalog.mjs";
import {allRoles, roleActions} from "./roles-f401.mjs";
export const roles = allRoles;
export const labels = {
  manageGoals44:"Gestionar metas gerenciales de la sede",
  productionSpec:"Consultar especificaciones técnicas de fabricación sin expediente clínico",
  manageInventory26:"Configurar cuarentena, lote obligatorio y reposición",
  manageCatalog:"Gestionar precios, convenios y consolidación de catálogo",
  managePersonnel:"Gestionar contratos y áreas",manageAttendance:"Gestionar turnos y vacaciones",managePayroll:"Calcular y aprobar planillas",settlePayroll:"Registrar pagos y adelantos",
  manageAdvanced:"Administrar contabilidad avanzada",consolidate20:"Ver resumen consolidado de sedes autorizadas",
  manageTax:"Administrar configuración y obligaciones fiscales de prueba",simulateTax:"Preparar comprobantes y simular respuestas (identidad fiscal)",
  manageWork:"Administrar laboratorios o cobertura",qualityWork:"Control de calidad y decisión de garantía",costWork:"Registrar costos y consumos de trabajo",
  manageCredit:"Políticas y aprobación de crédito",managePromotion:"Administrar campañas",customerCredit:"Registrar y aplicar crédito de cliente",
  manageBank:"Administrar cuentas y asignar movimientos",reconcileBank:"Registrar extractos y conciliar",operateTreasury:"Transferencias, liquidaciones y fondos",
  requestPurchase:"Solicitar y cotizar compras", approvePurchase:"Aprobar solicitudes y órdenes", returnPurchase:"Devolver compras", supplierCredit:"Gestionar anticipos y créditos",
  count:"Registrar conteos físicos", approveCount:"Aprobar conteos físicos", interbranch:"Trasladar entre sedes",
  read: "Ver",
  export: "Exportar o imprimir",
  create: "Crear",
  edit: "Editar",
  state: "Avanzar",
  pay: "Cobrar o pagar",
  refund: "Devolver",
  toggle: "Acción especial",
  discount: "Descontar",
  consent: "Registrar consentimiento",
  represent: "Gestionar representación",
  identity: "Revisar identidad",
  privacy37: "Gestionar expedientes de privacidad",
  merge: "Consolidar fichas",
  importContacts: "Importar fichas",
  manageClinical:"Gestionar especialistas", attachments:"Consultar y adjuntar archivos", amend:"Registrar enmiendas", attest:"Atestiguar documento", bindClinical:"Vincular profesional histórico", reminder:"Gestionar recordatorios",
};
export function options(role, k) {
  if (!Object.hasOwn(M, k) || !allowed(role, k)) return [];
  if(role==="Contador físico")return k==="stock"?["read","count"]:[];
  const specialist=roleActions(role,k);
  if(specialist!==null)return specialist;
  if(k==="home"&&role!=="Administrador")return ["read"];
  const m = M[k],
    actions = ["read", "export"];
  if(k==="prod"&&role==="Administrador")actions.push("manageCatalog");
  if(k==="staff"&&role==="Administrador")actions.push("managePersonnel");
  if(k==="attendance"&&role==="Administrador")actions.push("manageAttendance");
  if(k==="commission"&&["Administrador","Contabilidad"].includes(role))actions.push("managePayroll","settlePayroll");
  if(role==="Contabilidad"&&["staff","attendance","commission"].includes(k))return actions;
  if(["chart","asset","journal","budget","period","rates"].includes(k)&&["Administrador","Contabilidad"].includes(role))actions.push("manageAdvanced");
  if(k==="report"&&["Administrador","Contabilidad"].includes(role))actions.push("consolidate20");
  if(k==="report"&&role==="Administrador")actions.push("manageGoals44");
  if(["doc","sire"].includes(k)&&["Administrador","Contabilidad"].includes(role)){actions.push("manageTax");if(k==="doc")actions.push("simulateTax");}
  if(["lab","warranty"].includes(k)){if(role==="Administrador")actions.push("manageWork","costWork");if(role==="Administrador"||role==="Optometría")actions.push("qualityWork");}
  if(k==="treasury")actions.push("manageBank","reconcileBank","operateTreasury");
  if (role === "Ventas" && ["staff", "prod"].includes(k)) return actions;
  if (m.fields || ["rates", "rules", "family"].includes(k))
    actions.push("create");
  if (m.editable && m.fields) actions.push("edit");
  if (m.states.length) actions.push("state");
  if (["sale", "purchase"].includes(k)) actions.push("pay");
  if (k === "sale"){actions.push("refund","customerCredit");if(role!=="Ventas")actions.push("manageCredit","managePromotion");}
  if(k==="purchase"){actions.push("requestPurchase","returnPurchase","supplierCredit");if(role==="Administrador")actions.push("approvePurchase");}
  if (
    [
      "family",
      "pac",
      "cash",
      "period",
      "pay",
      "asset",
      "user",
      "journal",
      "doc",
      "reserve",
    ].includes(k)
  )
    actions.push("toggle");
  if (["pos", "quote"].includes(k)) actions.push("discount");
  if (k==="pac"){actions.push("consent","represent","identity");if(role==="Administrador")actions.push("merge","importContacts","privacy37");}
  if(k==="agenda"&&role==="Administrador")actions.push("manageClinical");
  if(["rx","clinical"].includes(k)){actions.push("attachments","amend","attest");if(role==="Administrador")actions.push("bindClinical");}
  if(k==="pac")actions.push("reminder");
  if(k==="stock"&&role==="Contabilidad") actions.push("count");
  if(k==="stock"&&role==="Administrador") actions.push("count","approveCount","manageInventory26");
  if(k==="transfer"&&role==="Administrador") actions.push("interbranch");
  return actions;
}
export function permissions(role, blocked = []) {
  const p = {};
  for (const k of Object.keys(M)) {
    const opts = options(role, k).filter(
      (a) => role === "Administrador" || !blocked.includes(k + "." + a),
    );
    p[k] = opts.includes("read") ? opts : [];
  }
  if (!p.prod.length || !p.pac.length) {
    p.quote = p.quote.filter((a) => a !== "create");
    p.pos = [];
  }
  if (!p.pos.includes("create")) p.pos = [];
  if (!p.pac.length) { p.family = []; p.clinical = []; }
  for(const k of ["rx","clinical"]){if(!p[k].includes("create"))p[k]=p[k].filter(a=>!["amend","attest","bindClinical"].includes(a));}
  if(!p.pac.includes("edit"))p.pac=p.pac.filter(a=>a!=="reminder");
  if (!p.pac.includes("edit")) {
    p.pac=p.pac.filter(a=>!["consent","represent","identity","merge","privacy37"].includes(a));
    p.family = p.family.filter((a) => a === "read");
    p.pac = p.pac.filter((a) => a !== "toggle");
  }
  if(!p.pac.includes("create"))p.pac=p.pac.filter(a=>a!=="importContacts");
  if (!p.order.length) p.delivery = [];
  if (!p.prod.length && role!=="Contador físico") {
    p.stock = [];
    p.alerts = [];
  }
  if (!p.sale.length && !p.purchase.length) p.due = [];
  if (!p.pay.length) p.bank = [];
  if (!p.pay.length || !p.journal.length) p.treasury = [];
  if (!p.journal.length) {
    p.ledger = [];
    p.trial = [];
    p.books = [];
    p.review = [];
    p.rules = [];
    p.report = [];
  }
  if (!["sale","purchase","prod","cash","journal"].every(k=>p[k].includes("read"))) p.review=[];
  if (!p.sale.length) {
    p.margin = [];
    p.analysis = [];
  }
  if (!p.pay.length) p.flow = [];
  return p;
}
