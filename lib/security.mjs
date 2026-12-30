import {audit54} from './audit54.mjs';
import {accountingView50} from "./accounting50.mjs";
import {saveDelivery47,deliveryView47} from "./delivery47.mjs";
import {quoteFollowup46,quoteRejection46,quoteView46} from "./quote46.mjs";
import {guardAppointment45,recordAppointment45,saveFollowup45,careView45} from "./care45.mjs";
import {executive44,saveExecutiveGoal44,exampleGoals44} from "./executive44.mjs";
import {additionalRole42,accountRoles42,accountMfa42,effectiveUser42,secondaryDenials42,assignAdditional42,chooseRole42,workspacePref42,saveWorkspacePref42} from "./roles42.mjs";
import {cpe43} from './cpe43.mjs';
import {notifications41,allowedCategory41} from './notifications41.mjs';
import {hostedDemo,demoSirePolicy40,isDemoDirectory} from "./hosted-demo.mjs";
import {assetFiscalView36} from './asset-fiscal36.mjs';
import {fiscalCross33} from './work33.mjs';
import {quoteRevision32,saveQuoteRevision32,enforceDiscount32} from './sales32.mjs';
import {cashPolicy30,pendingCash30} from "./treasury30.mjs";
import {policy29} from "./purchases29.mjs";
import {decimal,soles} from "./money.mjs";
import {duplicateFiscal28} from "./purchases28.mjs";
import {stockOps27,stockAction27,reservationOp27,transitOps27,transitAction27,countView27,transitView27,forecast27,verifyCompanySerial27} from "./inventory27.mjs";
import {stockOps26,stockAction26,transferRequest26,inventory26View,inventoryReport26} from "./inventory26.mjs";
import {catalogOps25,catalogAction25,opticalGuard25,unit25,snapshot25,save25,view25,mergeContracts25} from "./catalog25.mjs";
import {pricingRows} from "./catalog-more.mjs";
import {guarded24,propose24,resolve24,approvalView24,ledgerAt24} from "./accounting24.mjs";
import {reconstructFx} from "./fx-audit.mjs";
import {receipt} from "./idempotency.mjs";
import {buildReport22} from "./reports22.mjs";
import {export22} from "./report-export22.mjs";
import {staffOps,staffAction,staffGuard,recordStaffSales,staffView} from "./payroll.mjs";
import {advancedOps,advancedAction,advancedGuard,advancedView,consolidate20} from "./advanced-accounting.mjs";
import {normOps39,normAction39,normView39} from "./norm39.mjs";
import {taxOps,taxAction,taxGuard,recordFiscalDocs,fiscalView} from "./tax-more.mjs";
import {workOps,workAction,workGuard,recordCoverage,workView} from "./work-more.mjs";
import {salesOps,prepareSale,recordSale,salesAction,salesView} from "./sales-more.mjs";
import { methods, today } from "./catalog.mjs";
import {treasuryOps,treasuryAction,treasuryView} from "./treasury-more.mjs";
import {purchaseOps,purchaseAction,purchasesView} from "./purchases-more.mjs";
import {inventoryView,expireReservations,countAction,branchTransfer} from "./inventory-more.mjs";
import {prepareCatalogCommand,saveCatalogCommand,catalogMoreView} from "./catalog-more.mjs";
import {agendaSave,calendarAdminOps,manageCalendar,prepareClinicalDocument,registerDocument,clinicalOps,clinicalDocumentAction,reviewReminder,clinicalMoreView} from "./clinical-more.mjs";
import {privacyOps37,privacyAction37,privacyView37} from "./privacy37.mjs";
import {peopleOps,peopleMorePost,peopleMoreView,mergeCandidate} from "./people-more.mjs";
import {normalizedDoc,normalizedName} from "./people-helpers.mjs";
import {realMode,sessionModeValid,demoPasswords,validateSecurityConfig} from "./security-config.mjs";
import {enroll,validate} from "./factors.mjs";
import { productPost, productView } from "./products.mjs";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { clinicalPost, clinicalView } from "./clinical.mjs";
import { peoplePost, peopleView } from "./people.mjs";
import { post, decorate } from "./finance.mjs";
import { check } from "./core.mjs";
import { load,verify } from "./store.mjs";
import { derive } from "./views.mjs";
import { openDB, scope, log, installSite } from "./sites.mjs";
import { permissions, roles, options } from "./policy.mjs";
import {isSpecialist,canAdvanceRole} from "./roles-f401.mjs";
import { modules as M } from "./catalog.mjs";
const digest = (s) => createHash("sha256").update(s).digest("hex");
const matches = (u, p) =>
  timingSafeEqual(
    scryptSync(String(p || "").slice(0, 500), u?.salt || "invalid", 32),
    u ? Buffer.from(u.hash, "hex") : Buffer.alloc(32),
  );
function password(p) {
  check(
    typeof p === "string" &&
      p.length >= 12 &&
      p.length <= 128 &&
      p.trim() === p,
    "Usa de 12 a 128 caracteres sin espacios en los extremos.",
  );
  check(!realMode()||!demoPasswords.includes(p),"No se permiten contraseñas demo en modo real.");
  return p;
}
function assign(sql, uid, p, reset) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password(p), salt, 32).toString("hex");
  sql.prepare("UPDATE user SET hash=?,salt=? WHERE id=?").run(hash, salt, uid);
  sql.prepare("INSERT OR REPLACE INTO security VALUES(?,?)").run(uid, reset);
  sql.prepare("DELETE FROM sessions WHERE uid=?").run(uid);
  sql
    .prepare(
      "DELETE FROM attempts WHERE name=(SELECT Usuario FROM user WHERE id=?)",
    )
    .run(uid);
}
function brief(u) {
  return {
    id: u.id,
    Nombre: u.Nombre,
    Usuario: u.Usuario,
    Rol: u.Rol,
    Estado: u.Estado,
  };
}
const admin = (u) => u.Rol === "Administrador";
const sites = (sql, u) =>
  sql
    .prepare(
      "SELECT s.id,s.company,b.Sede,b.Nombre,b.id branch FROM sites s JOIN branch b ON b.id=s.branch WHERE ? OR EXISTS(SELECT 1 FROM access a WHERE a.site=s.id AND a.uid=?) ORDER BY s.id",
    )
    .all(+admin(u), u.id);
function blocked(sql, u) {
  const secondary=secondaryDenials42(sql,u);if(secondary!==null)return secondary;
  return sql
    .prepare("SELECT permission FROM restrictions WHERE uid=?")
    .all(u.id)
    .map((r) => r.permission);
}
const random = () => randomBytes(32).toString("hex");
function issue(sql, user, site, now) {
  // Keep at most eight simultaneous sessions for an individual account.
  sql.prepare("DELETE FROM sessions WHERE uid=? AND token NOT IN (SELECT token FROM sessions WHERE uid=? ORDER BY last DESC,created DESC,sid DESC LIMIT 7)").run(user.id,user.id);
  const token = random();
  sql
    .prepare("INSERT INTO sessions VALUES(?,?,?,?,?,?,?)")
    .run(
      digest(token),
      user.id,
      now + 8 * 3600000,
      site,
      now,
      now,
      (realMode()?"real-":"")+random().slice(0, 24),
    );
  return token;
}
function grant(sql, target, data) {
  if (!admin(target)) {
    check(
      Array.isArray(data.sites) && data.sites.length,
      "Selecciona al menos una sede",
    );
    const deny = data.deny || [];
    check(
      Array.isArray(deny) &&
        deny.every(
          (item) =>
            typeof item === "string" &&
            options(target.Rol, item.split(".")[0]).includes(
              item.split(".")[1],
            ),
        ),
      "Permiso no válido",
    );
    check(
      Object.entries(permissions(target.Rol, deny)).some(([k,a]) => k!=="home"&&a.length),
      "Habilita al menos una vista",
    );
  }
  assignAdditional42(sql,target,data);
  for (const t of ["access", "restrictions"])
    sql.prepare("DELETE FROM " + t + " WHERE uid=?").run(target.id);
  if (!admin(target)) {
    for (const site of new Set(data.sites))
      sql.prepare("INSERT INTO access VALUES(?,?)").run(target.id, site);
    for (const code of new Set(data.deny || []))
      sql.prepare("INSERT INTO restrictions VALUES(?,?)").run(target.id, code);
    sql.prepare("DELETE FROM workspace_pref42 WHERE uid=? AND NOT EXISTS(SELECT 1 FROM access a WHERE a.uid=workspace_pref42.uid AND a.site=workspace_pref42.site)").run(target.id);
  }
  sql.prepare("DELETE FROM sessions WHERE uid=?").run(target.id);
}
function business(sql, session, user, cmd, rights) {
  const local = scope(sql, session.site),
    d = load(local),
    before = structuredClone(d);
  const { k, id, data = {}, op = "save" } = cmd;
  if(realMode()&&["pos","sale","purchase","expense"].includes(k)&&op!=="refund"&&(data.Moneda==="USD"||op==="pay"&&local.prepare("SELECT 1 FROM foreign4 WHERE operation=?").get(id))&&(Number(data.Transferencia||0)>0||k==="expense"&&data.Medio==="Transferencia"))check(data.CuentaBancoUSD,"Selecciona la cuenta bancaria USD individual");
  check(cmd.version === d.version, "Hay cambios recientes. Recarga la página.");
  if(((k==="purchase"&&["save","receive15"].includes(op))||(k==="pos"&&op==="save"))&&methods.some(m=>Number(data[m]||0)!==0))check(rights[k==="pos"?"sale":"purchase"].includes("pay"),"Este perfil no puede registrar cobros ni pagos; solicita al responsable autorizado");
  if(k==="purchase"&&op==="save"&&!id&&rights.purchase.includes("create")){
    fiscalCross33(sql,scope,session.site,d,cmd);
    duplicateFiscal28(sql,scope,session.site,d,cmd);
    const policy=policy29(local);if(policy.threshold>0){
      const rate=data.Moneda==="USD"?local.prepare("SELECT rate FROM rates4 WHERE id=? AND day=?").get(Number(data.TasaId||0),data.Fecha)?.rate:10000;
      check(rate&&soles(decimal(data.Total),rate)<policy.threshold,"Compra sobre umbral exige orden con autorización superior");
    }
  }
  check(Object.hasOwn(M, k), "Módulo desconocido");
  check(rights[k].includes("read"), "Sin permiso para este módulo");
  if(["state","state18"].includes(op))check(canAdvanceRole(user.Rol,k,data.Estado),"Este estado requiere supervisión de calidad o entrega");
  if(user.Rol==="Contador físico")check(k==="stock"&&op==="captureBlind27","Cuenta exclusiva para conteo ciego");
  if(catalogOps25.includes(op)){const ref=catalogAction25(local,d,cmd,user,rights);log(sql,user.Usuario,"Catálogo · "+op,session.site,ref);return;}
  if(k==="pac"&&privacyOps37.includes(op)){check(user.Rol==="Administrador"&&rights.pac.includes("privacy37"),"Sin permiso de privacidad");const ref=privacyAction37(local,d,cmd,user);log(sql,user.Usuario,"Privacidad · "+op,session.site,ref);return;}
  opticalGuard25(local,d,cmd);
  if(k==="pac"&&op==="merge")mergeContracts25(local,id,data.Destino);
  if(k==="rates"&&op==="bcrpImport23"){
    check(rights.rates.includes("create"),"Sin permiso para registrar cotizaciones");
    check(Array.isArray(data.rows)&&data.rows.length===2,"Cotizaciones oficiales requeridas");
    for(const rate of data.rows){
      const existing=local.prepare("SELECT id FROM rates4 WHERE day=? AND source=? AND id IN (SELECT rate FROM rate_meta10 WHERE category=?) AND rate=?").get(rate.Fecha,rate.Fuente,rate.Tipo,Math.round(Number(rate.Cambio)*10000));
      if(!existing)post(local,d,structuredClone(d),{k:"rates",data:rate},user);
    }
    log(sql,user.Usuario,"Importación BCRPData SBS",session.site,data.rows[0].Fecha);
    return;
  }
  if(staffOps.includes(op)){
    const places=sites(sql,user),origin=places.find(x=>x.id===session.site);
    const ref=staffAction(local,d,cmd,user,rights,(c,options)=>post(local,d,structuredClone(d),c,user,options),places.filter(x=>x.company===origin.company&&x.id!==session.site));
    log(sql,user.Usuario,"Personal · "+op,session.site,ref);return;
  }
  staffGuard(local,d,cmd);
  if(advancedOps.includes(op)){
    if(op==='asset35'&&data.Fiscal==='Sí'&&rights.asset.includes('manageAdvanced')&&rights.vendor.includes('read'))fiscalCross33(sql,scope,session.site,d,cmd);
    const ref=advancedAction(local,d,cmd,user,rights,(c,options)=>post(local,d,structuredClone(d),c,user,options));
    log(sql,user.Usuario,"Contabilidad avanzada · "+op,session.site,ref);return;
  }
  advancedGuard(local,d,cmd);
  if(normOps39.includes(op)){const ref=normAction39(local,d,cmd,user,rights);log(sql,user.Usuario,"Normativa fiscal · "+op,session.site,ref);return;}
  if(taxOps.includes(op)){
    const ref=taxAction(local,d,cmd,user,rights,(ruc,prefix)=>{for(const {id} of sql.prepare("SELECT id FROM sites").all())check(!scope(sql,id).prepare("SELECT 1 FROM fiscal_series19 WHERE ruc=? AND prefix=?").get(ruc,prefix),"Serie de prueba ya asignada a otra sede o utilizada");});
    log(sql,user.Usuario,"Fiscal local · "+op,session.site,ref);return;
  }
  taxGuard(local,cmd);
  if(workOps.includes(op)){
    if(op==="bill18" && ["lab","warranty"].includes(k) && rights[k].includes("costWork") && rights.vendor.includes("read")) fiscalCross33(sql,scope,session.site,d,cmd);
    const ref=workAction(local,d,cmd,user,rights,(c,options)=>post(local,d,structuredClone(d),c,user,options));
    log(sql,user.Usuario,"Laboratorio / garantía · "+op,session.site,ref);return;
  }
  workGuard(local,d,cmd);
  if(k==="agenda"&&calendarAdminOps.includes(op)){
    check(rights.agenda.includes("manageClinical"),"Sin permiso para gestionar especialistas");
    const ref=manageCalendar(sql,session.site,cmd,user);
    log(sql,user.Usuario,"Agenda · "+op,session.site,ref);return;
  }
  if(["rx","clinical"].includes(k)&&clinicalOps.includes(op)){
    const permission={attach:"attachments",downloadClinical:"attachments",amend:"amend",attest:"attest",bindClinical:"bindClinical"}[op];
    check(rights[k].includes("read")&&rights.pac.includes("read")&&rights[k].includes(permission)&&(op==="downloadClinical"||rights[k].includes("create")),"Sin permiso para la gestión clínica");
    const result=clinicalDocumentAction(sql,session.site,d,cmd,user,clave=>matches(user,clave));
    log(sql,user.Usuario,M[k].t+" · "+op,session.site,result.id);
    return result.download?{download:result.download}:undefined;
  }
  if(k==="pac"&&op==="reviewReminder"){
    check(rights.pac.includes("reminder"),"Sin permiso para gestionar recordatorios");
    const result=reviewReminder(sql,session.site,d,cmd,user,rights);
    log(sql,user.Usuario,"Recordatorio · revisión manual",session.site,result.id);return;
  }
  if(k==="stock"&&stockOps27.includes(op)){
    const users=sql.prepare("SELECT * FROM user WHERE Rol=? AND Estado=?").all("Contador físico","Activo").filter(x=>sites(sql,x).some(p=>p.id===session.site)).map(x=>x.Usuario);
    const ref=stockAction27(local,d,cmd,user,rights,(c,options)=>post(local,d,structuredClone(d),c,user,options),users,c=>purchaseAction(local,d,c,user,(c,options)=>post(local,d,structuredClone(d),c,user,options)));log(sql,user.Usuario,"Inventario ampliado · "+op,session.site,ref);return;
  }
  if(k==="reserve"&&["splitReserve27","reassignReserve27"].includes(op)){const ref=reservationOp27(local,d,cmd,user,rights,(c,options)=>post(local,d,structuredClone(d),c,user,options));log(sql,user.Usuario,"Reserva · "+op,session.site,ref);return;}
  if(k==="transfer"&&transitOps27.includes(op)){transitAction27(sql,session,d,cmd,user,rights,sites(sql,user),scope,post,log);return;}
  if(k==="stock"&&stockOps26.includes(op)){
    const ref=stockAction26(local,d,cmd,user,rights,c=>post(local,d,structuredClone(d),c,user));log(sql,user.Usuario,"Inventario · "+op,session.site,ref);return;
  }
  if(k==="transfer"&&["requestTransfer26","reviewTransfer26"].includes(op)){
    transferRequest26(sql,session,d,cmd,user,rights,sites(sql,user),scope,branchTransfer,post,log);return;
  }
  if(k==="stock"&&["count","approveCount","rejectCount"].includes(op)){
    if((realMode()||isSpecialist(user.Rol))&&op==="approveCount")check(local.prepare("SELECT actor FROM count14 WHERE id=?").get(Number(id))?.actor!==user.Usuario,"Se requiere otro usuario para aprobar");
    check(rights.stock.includes(op==="count"?"count":"approveCount"),"Sin permiso para gestionar conteos");
    const ref=countAction(local,d,cmd,user,c=>post(local,d,structuredClone(d),c,user));log(sql,user.Usuario,"Inventario · "+op,session.site,ref);return;
  }
  if(k==="transfer"&&op==="interbranch"){
    check(!realMode()&&!isSpecialist(user.Rol),"Utiliza solicitud y aprobación de destino");
    check(rights.transfer.includes("interbranch"),"Sin permiso para trasladar entre sedes");
    const target=Number(data.SedeDestino),places=sites(sql,user),origin=places.find(x=>x.id===session.site);
    check(target!==session.site&&places.some(x=>x.id===target&&x.company===origin.company),"Selecciona otra sede autorizada de la misma empresa");
    const ref=branchTransfer(sql,session.site,target,d,cmd,user,scope,post);log(sql,user.Usuario,"Traslado · salida",session.site,ref);log(sql,user.Usuario,"Traslado · entrada",target,ref);return;
  }
  if(treasuryOps.includes(op)){
    const cashOp=["open16","count16","approveCash30","cashPolicy30","investigate31"].includes(op),permission=op==="open16"?"create":cashOp?"toggle":["account16","assign16","bankPolicy31"].includes(op)?"manageBank":["statement16","match16","importStatement30","unmatch30","closeBank30","importOFX31","groupMatch31","groupRemove31","reopenBank31"].includes(op)?"reconcileBank":"operateTreasury";
    check(k===(cashOp?"cash":"treasury")&&rights[k].includes(permission),"Sin permiso para gestión de tesorería");
    if(["approveCash30","cashPolicy30","bankPolicy31","reopenBank31","fundPolicy31","fundReview31","resolveDispute31"].includes(op))check(user.Rol==="Administrador"&&rights.journal.includes("create"),"Solo administración con permiso contable");
    if(permission==="operateTreasury")check(rights.journal.includes("create")||(user.Rol==="Tesorero"&&rights.journal.includes("read")),"Sin permiso para contabilizar tesorería");
    const ref=treasuryAction(local,d,cmd,user,(c,options)=>post(local,d,structuredClone(d),c,user,options));
    log(sql,user.Usuario,"Tesorería · "+op,session.site,ref);return;
  }
  if(k==="cash"&&op==="save")check(!cashPolicy30(local).required&&!pendingCash30(local),"Utiliza apertura controlada y resuelve diferencias pendientes");
  if(k==="cash"&&op==="toggle")check(!local.prepare("SELECT 1 FROM cash_turn16 WHERE turn=?").get(id),"Cierra el turno controlado mediante el arqueo por denominaciones");
  if(k==="purchase"&&purchaseOps.includes(op)){
    const permission={request15:"requestPurchase",reviseRequest29:"requestPurchase",policyPurchase29:"approvePurchase",approveRequest15:"approvePurchase",rejectRequest15:"approvePurchase",offer15:"requestPurchase",order15:"approvePurchase",cancelOrder15:"approvePurchase",receive15:"create",return15:"returnPurchase",returnMulti29:"returnPurchase",advance15:"supplierCredit",applyCredit15:"supplierCredit",refundCredit29:"supplierCredit"}[op];
    check(rights.purchase.includes(permission)&&rights.vendor.includes("read")&&rights.prod.includes("read"),"Sin permiso para esta gestión de compras");
    if(op==="receive15"){
      if(data.CuarentenaRecepcion29==="Sí")check(rights.stock.includes("manageInventory26"),"Sin permiso para bloquear partidas");
      check(rights.warehouse.includes("read")||rights.stock.includes("read"),"Sin acceso a almacenes");
      if(methods.some(m=>Number(data[m]||0)>0))check(rights.purchase.includes("pay"),"Sin permiso de pago");
    }
    if(op==="refundCredit29")check(rights.treasury.includes("read"),"Sin acceso a cuentas bancarias");
    if(["advance15","applyCredit15","refundCredit29"].includes(op))check(rights.purchase.includes("pay"),"Sin permiso de pago");
    if((realMode()||isSpecialist(user.Rol))&&["approveRequest15","rejectRequest15"].includes(op))check(local.prepare("SELECT actor FROM request15 WHERE id=?").get(Number(id))?.actor!==user.Usuario,"Se requiere otro usuario para resolver la solicitud");
    fiscalCross33(sql,scope,session.site,d,cmd);
    duplicateFiscal28(sql,scope,session.site,d,cmd);
    const ref=purchaseAction(local,d,cmd,user,(c,options)=>post(local,d,structuredClone(d),c,user,options));
    log(sql,user.Usuario,"Compras · "+op,session.site,ref);return;
  }
  if(k==="sale"&&salesOps.includes(op)){
    const permission=["policy17","approval17","policy32","revokeApproval32","reschedule32"].includes(op)?"manageCredit":["campaign17","disableCampaign17"].includes(op)?"managePromotion":["return17","returnAll17"].includes(op)?"refund":"customerCredit";
    check(rights.sale.includes(permission),"Sin permiso para gestión comercial");
    if(permission==="customerCredit")check(rights.sale.includes("pay"),"Sin permiso de cobro");
    if(op==="refundCustomer32")check((rights.journal.includes("create")||(user.Rol==="Tesorero"&&rights.journal.includes("read")&&rights.treasury.includes("operateTreasury")))&&rights.treasury.includes("read"),"Sin permiso contable o bancario");
    if(op==="policy32")check(admin(user),"Solo administración configura política global");
    if(["policy17","approval17","advance17"].includes(op))check(rights.pac.includes("read"),"Sin acceso a responsables");
    const ref=salesAction(local,d,cmd,user,(c,options)=>post(local,d,structuredClone(d),c,user,options));
    recordFiscalDocs(local,d,before,user);
  recordStaffSales(local,d,before,user);
    log(sql,user.Usuario,"Ventas · "+op,session.site,ref);return;
  }
  const special=k==="pac"&&peopleOps.includes(op);
  const action = special ? (op==="importContacts"?"create":"edit") : op === "save" ? (id ? "edit" : "create") : op;
  check(
    ["create", "edit", "state", "pay", "refund", "toggle"].includes(action) &&
      rights[k].includes(action),
    "Sin permiso para esta acción",
  );
  if(special){
    const permission={verifyIdentity:"identity",revokeRepresentation:"represent"}[op]||op;
    check(rights.pac.includes(permission),"Sin permiso para esta gestión de ficha");
    const result=peopleMorePost(local,d,cmd,user,row=>{
      check(!d.pac.some(p=>mergeCandidate(p,row.data)||(!p.Documento&&!row.data.Documento&&normalizedName(p.Nombre)===normalizedName(row.data.Nombre)&&(!p.Nacimiento||!row.data.Nacimiento))),"Posible duplicado; revisa la ficha manualmente");
      const prior=structuredClone(d);
      return peoplePost(local,d,row,user,rights,()=>post(local,d,prior,row,user));
    });
    log(sql,user.Usuario,"Pacientes · "+op,session.site,result.id);
    return;
  }
  if (k === "purchase" && op === "save") {
    check(rights.vendor.includes("read") && rights.prod.includes("read"), "Sin acceso a proveedores o productos");
    if (data.Almacén) check(rights.warehouse.includes("read")||rights.stock.includes("read"), "Sin acceso a almacenes");
  }
  if (k === "pos" && data.Entrega)
    check(
      rights.order.includes("create"),
      "No puedes crear órdenes de trabajo",
    );
  if(k==="order"&&op==="save"&&!rights.rx.includes("read")){
    check(!data.Receta,"No puedes vincular recetas");
    if(id)data.Receta=d.order.find(o=>o.id===id)?.Receta||"";
  }
  if (k === "pos" && data.Receta)
    check(rights.rx.includes("read"), "No puedes vincular recetas");
  const revision32=quoteRevision32(local,d,cmd,user,rights);
  const unit=unit25(local,d,cmd);
  const commercial=prepareCatalogCommand(local,d,cmd,rights);
  const saleMeta=prepareSale(local,d,cmd,rights,user);
  const catalogSnapshot=snapshot25(local,d,cmd,commercial,unit||((k==="purchase"&&commercial?.unit)?[{product:data.Producto,unit:commercial.unit,quantity:commercial.quantity,factor:commercial.factor}]:null),user.Usuario,pricingRows(local));
  if (["quote", "pos"].includes(k)) {
    check(
      (!data.Descuento || Number(data.Descuento) === 0) && (!data.ListaPrecio || ["Público","Histórica sin lista"].includes(data.ListaPrecio)) ||
        rights[k].includes("discount"),
      "Sin permiso para descuentos",
    );
    if (cmd.source)
      check(
        rights.quote.includes("state"),
        "Sin permiso para convertir cotizaciones",
      );
    if (data.Reserva)
      check(
        rights.reserve.includes("toggle"),
        "Sin permiso para aplicar reservas",
      );
  }
  if (k === "user") {
    check(
      admin(user) && id !== user.id,
      "No puedes modificar tu propia cuenta desde este panel",
    );
    if (op === "save") password(data.Clave);
  }
  if (k === "branch" && id) {
    const b = d.branch.find((x) => x.id === id);
    check(
      b && b.Nombre === data.Nombre?.trim(),
      "Para renombrar la empresa usa el panel de sedes",
    );
  }
  // Los IDs del directorio deben ser únicos incluso al crear desde sedes distintas.
  if (!id && ["branch", "user"].includes(k)) {
    while (
      d[k].some(
        (r) =>
          r.id === k.toUpperCase() + "-" + String(d.n + 1).padStart(4, "0"),
      )
    )
      d.n++;
  }
  guardAppointment45(sql,session.site,cmd,before);
  let prepared;
  if(["rx","clinical"].includes(k)&&op==="save"&&!id){prepared=prepareClinicalDocument(sql,session.site,d,cmd);cmd=prepared.cmd;}
  const result = k === "clinical" ? clinicalPost(local, d, cmd, user, rights) : peoplePost(local, d, cmd, user, rights, () =>
    k==="agenda"&&op==="save"?agendaSave(sql,session.site,d,before,cmd,user):productPost(local, d, cmd, user, () => post(local, d, before, cmd, user)),
  );
  recordAppointment45(sql,local,session.site,user,cmd,before,result);
  quoteRejection46(sql,session.site,user,cmd,result);
  saveCatalogCommand(local,k,result,commercial);
  save25(local,result,catalogSnapshot,user);
  if(k==="quote"&&op==="save")enforceDiscount32(local,result);
  saveQuoteRevision32(local,revision32,result,c=>post(local,d,structuredClone(d),c,user));
  recordSale(local,d,result,saleMeta);
  recordCoverage(local,d,result,saleMeta);
  recordFiscalDocs(local,d,before,user);
  recordStaffSales(local,d,before,user);
  if(prepared)registerDocument(local,k,result.id,prepared.professional,prepared.consent);
  if (k === "user") {
    if (op === "save") {
      sql.prepare("INSERT INTO security VALUES(?,1)").run(result.id);
      grant(sql, result, data);
    } else sql.prepare("DELETE FROM sessions WHERE uid=?").run(result.id);
  }
  if (k === "branch" && !id) installSite(sql, result, result.Nombre);
  if (k === "branch") {
    check(
      !sql
        .prepare(
          "SELECT Nombre,Sede FROM branch GROUP BY Nombre,Sede HAVING count(*)>1",
        )
        .get(),
      "La sede ya existe para esta empresa",
    );
  }
  log(sql, user.Usuario, M[k].t + " · " + action, session.site, result.id);
}
function response(sql, u, session, now) {
  const root = admin(u),
    places = sites(sql, u);
  const site = places.find((s) => s.id === session.site);
  check(site, "Acceso a la sede revocado");
  const sessions = sql
    .prepare(
      "SELECT sid,created,last,expiry,site,Usuario FROM sessions JOIN user ON uid=user.id WHERE ? OR uid=? ORDER BY last DESC",
    )
    .all(+root, u.id);
  const rights = permissions(u.Rol, blocked(sql, u));
  const db = load(scope(sql, site.id));
  db.principal = db.warehouse.at(-1)?.id;
  for (const k of Object.keys(M)) if (!rights[k].includes("read")) db[k] = [];
  db.user = db.user.map((x) => ({
    ...brief(x),
    sites: sites(sql, x).map((s) => s.id),
    deny: blocked(sql, x),
    additional: additionalRole42(sql,x.id),
  }));
  if (root)
    db.branch.sort(
      (a, b) => Number(a.id === site.branch) - Number(b.id === site.branch),
    );
  if (!root) {
    for (const x of db.pac) if (!rights.rx.includes("read")) delete x.Notas;
    if (["Ventas","Vendedor"].includes(u.Rol))
      db.staff = db.staff.map(({ id, Nombre, Cargo }) => ({
        id,
        Nombre,
        Cargo,
      }));
    if (!rights.journal.length) {
      for (const p of [...db.prod, ...db.sale, ...db.quote]) {
        delete p.Costo;
        for (const line of p.Detalle || []) delete line.Costo;
      }
    }
  }
  productView(scope(sql, site.id), db, rights);
  catalogMoreView(scope(sql, site.id),db,rights);
  view25(scope(sql,site.id),db,rights);
  clinicalView(scope(sql, site.id), db, rights);
  peopleView(scope(sql, site.id), db, rights);
  peopleMoreView(scope(sql,site.id),db,rights);
  privacyView37(scope(sql,site.id),db,rights);
  clinicalMoreView(sql,site.id,db,rights,u);
  careView45(sql,site.id,db,rights);
  quoteView46(sql,site.id,db,rights);
  if(!rights.rx.includes("read"))for(const o of db.order)delete o.Receta;
  if(root && rights.pac.includes("read") && db.pac.some(p=>p.Documento)){
    const primary=new Map();
    for(const p of db.pac.filter(p=>p.Documento && !p.FichaPrincipal)){
      const key=normalizedDoc(p.Documento);
      if(!primary.has(key))primary.set(key,[]);
      primary.get(key).push(p);p.CoincidenciasSedes=[];
    }
    for(const branch of places.filter(a=>a.company===site.company&&a.id!==site.id)){
      const foreign=scope(sql,branch.id);
      const kinds=new Map(foreign.prepare("SELECT * FROM profiles5").all().map(p=>[p.person,p]));
      const aliases=new Set(foreign.prepare("SELECT source FROM aliases11").all().map(p=>p.source));
      for(const p of foreign.prepare('SELECT id,Documento FROM pac').all()){
        if(!p.Documento||aliases.has(p.id))continue;
        for(const here of primary.get(normalizedDoc(p.Documento))||[]){
          const kind=kinds.get(p.id)?.kind;
          if(kind===here.Identificación || kind==="Otro" || here.Identificación==="Otro") here.CoincidenciasSedes.push({Sede:branch.Sede,site:branch.id,id:p.id,Estado:kinds.get(p.id)?.active?"Activo":"Archivado"});
        }
      }
    }
  }
  inventoryView(scope(sql,site.id),db,rights);
  inventory26View(scope(sql,site.id),db,rights,u);
  countView27(scope(sql,site.id),db,u,rights);
  if(u.Rol==="Contador físico"){delete db.SesionesConteo26;delete db.Conteos;delete db.Cuarentenas26;delete db.Reposicion26;}
  if(rights.stock.includes("manageInventory26"))db.Contadores27=sql.prepare("SELECT * FROM user WHERE Rol=? AND Estado=?").all("Contador físico","Activo").filter(x=>sites(sql,x).some(p=>p.id===site.id)).map(x=>x.Usuario);
  if(rights.pos.includes("create")||rights.reserve.includes("create")||rights.stock.includes("read")) db.AlmacenesInventario=scope(sql,site.id).prepare("SELECT id,Nombre FROM warehouse ORDER BY posicion DESC").all();
  if(rights.transfer.includes("interbranch")){
    db.SedesInventario=places.filter(p=>p.company===site.company&&p.id!==site.id).map(p=>({...p,Almacenes:scope(sql,p.id).prepare("SELECT id,Nombre FROM warehouse").all()}));
    db.SolicitudesTraslado26=sql.prepare("SELECT * FROM transfer_request26 WHERE origin=? OR destination=? ORDER BY created DESC LIMIT 200").all(site.id,site.id).map(r=>({...r,command:JSON.parse(r.command)}));
    db.Transitos27=transitView27(sql,site.id);
    db.TrasladosSedes=sql.prepare("SELECT * FROM branch_transfer14 WHERE origin=? OR destination=? ORDER BY day DESC,rowid DESC LIMIT 200").all(site.id,site.id);
  }
  purchasesView(scope(sql,site.id),db,rights);
  deliveryView47(sql,site.id,db,rights);
  decorate(scope(sql, site.id), db, rights);
  salesView(scope(sql,site.id),db,rights);
  workView(scope(sql,site.id),db,rights);
  fiscalView(scope(sql,site.id),db,rights);
  normView39(scope(sql,site.id),db,rights);
  advancedView(scope(sql,site.id),db,rights);
  assetFiscalView36(scope(sql,site.id),db,rights);
  staffView(scope(sql,site.id),db,rights,places.filter(x=>x.company===site.company&&x.id!==site.id));
  if(rights.report.includes("consolidate20")&&rights.journal.includes("read"))db.Consolidacion20=consolidate20(sql,scope,load,places,site);
  treasuryView(scope(sql,site.id),db,rights);
  db.Aprobaciones24=approvalView24(sql,site.id,u,rights);
  accountingView50(db,rights);
  if(["sale","purchase","pos","expense"].some(k=>rights[k].includes("read"))){db.CuentasUSD24=scope(sql,site.id).prepare("SELECT id,name FROM bank_account16 WHERE currency='USD'").all();db.CuentasPEN30=scope(sql,site.id).prepare("SELECT id,name FROM bank_account16 WHERE currency='PEN'").all();}
  // Reapply sensitive-field policy after enrichment, including historic laboratory rows.
  if(!rights.journal.includes("read")){
    for(const row of [...db.prod,...db.sale,...db.quote,...db.lab,...db.warranty]) {
      delete row.Costo;delete row.CostoDevuelto;
      for(const line of row.Detalle||[])delete line.Costo;
    }
    for(const movement of db.move){delete movement.Valor;delete movement.CostoLocal;delete movement.ValorLocal;}
    for(const transfer of db.TrasladosSedes||[])delete transfer.value;
  }
  if(u.Rol==="Contador físico"){const allowedKeys=new Set(["version","n","principal","prod","warehouse","AlmacenesInventario","Controles27"]);for(const k of Object.keys(db))if(!allowedKeys.has(k)){if(Object.hasOwn(M,k))db[k]=[];else delete db[k];}}
  const events = root
    ? sql.prepare("SELECT * FROM events ORDER BY id DESC LIMIT 200").all()
    : rights.audit.includes("read") ? sql.prepare("SELECT * FROM events WHERE site=? ORDER BY id DESC LIMIT 200").all(site.id) : [];
  return {
    db,
    me: {
      ...brief(u),
      mfa: !!sql.prepare("SELECT 1 FROM factors WHERE uid=?").get(u.id),
      mfaRequired: accountMfa42(sql,u),
      roles:accountRoles42(sql,u),
      baseRole:u.baseRole||u.Rol,
      workspace:workspacePref42(sql,u,site.id,rights),
      site: site.id,
      places,
      sid: session.sid,
      rights,
      events,
      sessions,
      now,
      approvalRequired:realMode(),
    },
  };
}
const isBusy=e=>[5,6].includes(Number(e?.errcode)&255)||/database (?:is locked|table is locked|is busy)/i.test(e?.message||"");
const busyResponse=()=>({status:503,body:{error:"Base ocupada temporalmente. Reintenta la operación.",retryable:true}});
export function execute(cmd, token = "", dir = "data", now = Date.now()) {
  cmd=cmd?structuredClone(cmd):cmd;
  let sql;
  validateSecurityConfig();
  try{sql=openDB(dir);}catch(e){if(isBusy(e))return busyResponse();throw e;}
  const key = digest(token);
  let actor = "Anónimo",
    site = null;
  try {
    sql.exec("BEGIN IMMEDIATE");
    // Detect committed revocations, including other users/sessions, without trusting client-provided SIDs.
    const trackSessions=cmd&&(cmd.k==="user"||["login","recover","switch","switchRole42","logout","revoke","password","factor","renewRescue","grant","reset"].includes(cmd.op));
    const beforeSessions=trackSessions?sql.prepare("SELECT sid,site FROM sessions").all():null;
    const finish = (body, cookie, status = 200) => {
      const active=beforeSessions&&new Map(sql.prepare("SELECT sid,site FROM sessions").all().map(s=>[s.sid,s.site]));
      const purgeSire=beforeSessions?.filter(s=>active.get(s.sid)!==s.site).map(s=>s.sid)||[];
      sql.exec("COMMIT");
      return { body, cookie, status, ...(purgeSire.length?{purgeSire}:{}) };
    };
    const get = (q, ...v) => sql.prepare(q).get(...v);
    const write = (q, ...v) => sql.prepare(q).run(...v);
    const data = cmd?.data || {},
      op = cmd?.op;
    write(
      "DELETE FROM sessions WHERE expiry<=? OR last<=?",
      now,
      now - 1800000,
    );
    write("DELETE FROM attempts WHERE until_ms<=?", now);
    let session = get("SELECT * FROM sessions WHERE token=?", key);
    let u = get(
      "SELECT * FROM user WHERE id=? AND Estado='Activo'",
      session?.uid || "",
    );
    if(session&&u)u=effectiveUser42(sql,u,session);
    if(session && (!sessionModeValid(session.sid)||!u||(accountMfa42(sql,u)&&!get("SELECT 1 FROM factors WHERE uid=?",u.id)))){
      write("DELETE FROM sessions WHERE token=?",key);session=null;u=null;
    }
    const pending = get("SELECT uid FROM security WHERE reset=2");
    if (pending) {
      if (op !== "setup") return finish({ login: true, setup: true }, "");
      assign(sql, pending.uid, cmd.Clave, 0);
      log(sql, "admin", "Configuración inicial", 1);
      return finish(
        {
          login: true,
          notice: "Contraseña guardada. Ingresa con tu nueva clave.",
        },
        "",
      );
    }
    let cookie;
    if (op === "login" || op === "recover") {
      const name = String(cmd.Usuario || "")
        .trim()
        .slice(0, 500);
      check(
        typeof cmd.Clave === "string" && cmd.Clave.length <= 500,
        "Clave inválida",
      );
      const candidate = get("SELECT * FROM user WHERE Usuario=?", name);
      const attemptKey = candidate ? candidate.Usuario : "\u0000unknown";
      const tries = get("SELECT * FROM attempts WHERE name=?", attemptKey);
      if (tries?.fails >= 5)
        return finish(
          { error: "Demasiados intentos. Espera 15 minutos." },
          undefined,
          429,
        );
      const factor = candidate && get("SELECT * FROM factors WHERE uid=?",candidate.id);
      const recovering = op === "recover";
      const validPassword = matches(candidate,cmd.Clave) && (!realMode()||!demoPasswords.includes(cmd.Clave));
      const validRescue = factor?.rescue && typeof cmd.rescue==="string" && timingSafeEqual(Buffer.from(digest(cmd.rescue),"hex"),Buffer.from(factor.rescue,"hex"));
      const step = factor && (recovering ? validRescue : validPassword) && validate(factor,cmd.code,now);
      if (candidate?.Estado !== "Activo" || (recovering ? !validRescue || !step : !validPassword || (factor && !step && (!validRescue || !!cmd.code)))) {
        write(
          "INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(name) DO UPDATE SET fails=fails+1,until_ms=excluded.until_ms",
          attemptKey,
          now + 900000,
        );
        log(sql, candidate?.Usuario || "Desconocido", "Acceso rechazado");
        return finish({ error: "Usuario o clave incorrectos. Si activaste el autenticador, revisa el código." }, undefined, 401);
      }
      if (step && recovering) write("UPDATE factors SET last=? WHERE uid=?",step,candidate.id);
      if (recovering) {
        assign(sql,candidate.id,cmd.Clave,0);
        write("UPDATE factors SET rescue=NULL WHERE uid=?",candidate.id);
        log(sql,candidate.Usuario,"Recuperación de contraseña");
        return finish({login:true,notice:"Contraseña renovada. Usa el siguiente código e ingresa. Renueva tu código de recuperación en tu cuenta."},"");
      }
      if (factor && !step && validRescue) {
        write("DELETE FROM factors WHERE uid=?",candidate.id);
        write("DELETE FROM sessions WHERE uid=?",candidate.id);
        log(sql,candidate.Usuario,"Recuperación de autenticador");
        return finish({login:true,notice:"Autenticador retirado. Ingresa y vuelve a activar la verificación."},"");
      }
      u = candidate;
      write("DELETE FROM attempts WHERE name=?", name);
      const force =
        get("SELECT reset FROM security WHERE uid=?", u.id)?.reset ||
        ["Mena2026!", "Lumen2026!"].includes(cmd.Clave);
      if (force && !cmd.nueva)
        return finish({ login: true, rotate: true, account: name });
      if (step) write("UPDATE factors SET last=? WHERE uid=?",step,candidate.id);
      if (force) {
        check(
          cmd.nueva !== cmd.Clave,
          "Elige una contraseña distinta de la temporal",
        );
        assign(sql, u.id, cmd.nueva, 0);
        log(sql, u.Usuario, "Cambio de clave inicial");
      }
      if(accountMfa42(sql,u)&&!factor){
        if(!cmd.enrollment) return finish({login:true,enroll:true,account:name},"");
        check(typeof cmd.enrollment.rescue==="string" && /^[a-f0-9]{48}$/.test(cmd.enrollment.rescue),"Código de recuperación inválido");
        const [secret,enrolledStep]=enroll(u.id,cmd.enrollment.seed,cmd.enrollment.code,now);
        write("INSERT INTO factors VALUES(?,?,?,?)",u.id,secret,enrolledStep,digest(cmd.enrollment.rescue));
        write("DELETE FROM sessions WHERE uid=?",u.id);
        log(sql,u.Usuario,"Segundo factor obligatorio activado");
        return finish({login:true,notice:"Autenticador activo. Espera el siguiente código para ingresar."},"");
      }
      const first = sites(sql, u)[0];
      check(first, "Cuenta sin sede");
      write("DELETE FROM sessions WHERE token=?", key);
      cookie = issue(sql, u, first.id, now);
      session = get("SELECT * FROM sessions WHERE token=?", digest(cookie));
      log(sql, u.Usuario, "Inicio de sesión", first.id);
    } else if (!u) return finish({ login: true }, "");
    actor = u.Usuario;
    site = session.site;
    check(
      sites(sql, u).some((x) => x.id === site),
      "Sede no autorizada",
    );
    // Read-only audit query bypasses loading/enriching every business module.
    if(op==="audit54"){
      check(cmd.sid===session.sid&&cmd.site===site,"Cambió la cuenta o sede activa. Recarga antes de continuar.");
      const audit=audit54(sql,site,u,permissions(u.Rol,blocked(sql,u)),data);
      write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
      return finish({audit});
    }
    // Only materialize the full ledger for reservation expiration when there is work.
    // Keep the version check and automatic releases in the same writer transaction.
    const local=scope(sql,site), day=today();
    const priorVersion=local.prepare("SELECT version FROM control WHERE id=1").get().version;
    let current={version:priorVersion};
    if(local.prepare("SELECT 1 FROM reserve WHERE Estado='Reservada' AND Vence<? LIMIT 1").get(day)){
      current=load(local);
      for(const ref of expireReservations(local,current,day))log(sql,"Sistema","Reserva vencida · liberación automática",site,ref);
    }
    if(cmd?.version===priorVersion)cmd.version=current.version;
    if (cmd && op !== "login") {
      check(
        cmd.sid === session.sid && cmd.site === site,
        "Cambió la cuenta o sede activa. Recarga antes de continuar.",
      );
      if(op==="workspacePrefs42"){
        const rights=permissions(u.Rol,blocked(sql,u));
        const workspace=saveWorkspacePref42(sql,u,site,rights,data);
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        return finish({workspace});
      }
      if(op==="switchRole42"){
        const previous=u.Rol;
        u=chooseRole42(sql,u,session,data.role);
        session.sid=(realMode()?"real-":"")+random().slice(0,24);
        write("UPDATE sessions SET sid=?,last=? WHERE token=?",session.sid,now,key);
        log(sql,actor,"Cambio de perfil",site,previous+" → "+u.Rol);
        return finish(response(sql,u,session,now));
      }
      if(op==="cpe43"){
        check(!realMode(),"Laboratorio CPE disponible exclusivamente en modo de demostración");
        const result=cpe43(scope(sql,site),permissions(u.Rol,blocked(sql,u)),data);
        if(result.download)log(sql,actor,"Descarga fiscal LOCAL_TEST",site,result.download.name);
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        return finish(result);
      }
      if(op==="diagnostic42"){
        const rights=permissions(u.Rol,blocked(sql,u));
        check(u.Rol==="Administrador"&&["config","review","asset","treasury","pay","due","quote","lab","cash","prod","sale","purchase","journal"].every(k=>rights[k]?.includes("read")),"Sin permiso para diagnóstico de sede");
        const local=scope(sql,site);
        let basic=true;try{verify(local,false);}catch{basic=false;}
        const rows=derive(response(sql,u,session,now).db).review.map(r=>({concept:r.Concepto,difference:r.Diferencia,ok:r.Diferencia===0}));
        return finish({diagnostic:{site,schema:sql.prepare("PRAGMA user_version").get().user_version,at:new Date(now).toISOString(),basic,rows,hosted:hostedDemo()}});
      }
      if(op==="requestStatus24"){
        check(typeof data.requestId==="string"&&/^[a-zA-Z0-9_-]{16,80}$/.test(data.requestId),"Identificador inválido");
        const r=get("SELECT stamp FROM request23 WHERE uid=? AND site=? AND request=?",u.id,site,data.requestId);
        return finish({committed:!!r,stamp:r?.stamp||null});
      }
      if(op==="forecast27"){const rights=permissions(u.Rol,blocked(sql,u));check(rights.stock.includes("read")&&rights.move.includes("read")&&rights.journal.includes("read"),"Informe reservado a contabilidad");const local=scope(sql,site),d=load(local);check(d.warehouse.some(w=>w.id===data.Almacén),"Almacén inválido");return finish({forecast:forecast27(local,d,data.Almacén,today())});}
      if(op==="inventoryReport26"){const rights=permissions(u.Rol,blocked(sql,u));check(rights.stock.includes("read")&&rights.move.includes("read"),"Sin permiso para informe de inventario");return finish({report:inventoryReport26(scope(sql,site),load(scope(sql,site)),data.Fecha,data.Almacén,rights.journal.includes("read"))});}
      if(op==="auditLedger24"){
        const rights=permissions(u.Rol,blocked(sql,u));
        check(rights.journal.includes("read")&&rights.treasury.includes("read"),"Sin permiso para auxiliares históricos");
        return finish({audit:ledgerAt24(scope(sql,site),load(scope(sql,site)),data.Fecha)});
      }
      if(op==="approve24"){
        const rights=permissions(u.Rol,blocked(sql,u));
        const ref=resolve24(sql,site,u,rights,data,current.version,c=>{
          const p=get("SELECT proposer FROM approval24 WHERE id=? AND site=?",data.id,site);
          const proposer=p&&get("SELECT * FROM user WHERE id=?",p.proposer);
          check(proposer?.Estado==="Activo"&&sites(sql,proposer).some(x=>x.id===site)&&permissions(proposer.Rol,blocked(sql,proposer))[c.k]?.includes("read"),"La persona solicitante ya no tiene acceso; rechaza la solicitud");
          // Revalidate the exact proposed operation against the current permissions, not just read access.
          // The guarded operations are SQLite-only: roll back every dry-run change before posting as reviewer.
          sql.exec("SAVEPOINT recheck_proposer24");
          try{
            business(sql,{site},proposer,structuredClone(c),permissions(proposer.Rol,blocked(sql,proposer)));
            verifyCompanySerial27(sql,scope);
          }catch(e){
            if(isBusy(e))throw e;
            check(false,"La persona solicitante ya no puede ejecutar esta operación o las condiciones cambiaron; rechaza la solicitud");
          }finally{sql.exec("ROLLBACK TO recheck_proposer24; RELEASE recheck_proposer24");}
          business(sql,session,u,c,rights);verifyCompanySerial27(sql,scope);
        });
        log(sql,actor,"Decisión contable · "+data.decision,site,ref);
        return finish(response(sql,u,session,now));
      }
      if(op==="auditFx23"){
        const rights=permissions(u.Rol,blocked(sql,u));
        check(["rates","sale","purchase","expense","journal","pay"].every(k=>rights[k].includes("read")),"Sin permiso para el auxiliar cambiario");
        return finish({audit:reconstructFx(scope(sql,site),load(scope(sql,site)),data.Fecha)});
      }
      if(op==="sireAuth37"){
        const rights=permissions(u.Rol,blocked(sql,u));
        check(rights.sire.includes("read")&&rights.sire.includes("manageTax"),"Sin permiso para consultar SIRE");
        if(hostedDemo()){const policy=demoSirePolicy40();check(isDemoDirectory(dir)&&u.Rol==="Administrador"&&policy,"Consulta SIRE privada no habilitada");return finish({authorized:true,sid:session.sid,site,isolated:true});}
        const profile=scope(sql,site).prepare("SELECT ruc FROM fiscal_profile19 ORDER BY id DESC LIMIT 1").get();
        check(profile?.ruc,"Configura el RUC fiscal de la sede");
        return finish({authorized:true,sid:session.sid,site,ruc:profile.ruc});
      }
      if(op==="bcrpAuth23"){
        check(permissions(u.Rol,blocked(sql,u)).rates.includes("create"),"Sin permiso para registrar cotizaciones");
        return finish({authorized:true});
      }
      if(op==="notifications41"){
        check(u.Rol!=="Auditor","El perfil auditor sólo consulta registros y evidencia");
        const rights=permissions(u.Rol,blocked(sql,u)),cache=new Map();
        const owner=(uid,category)=>{
          if(!cache.has(uid)){const candidate=get("SELECT * FROM user WHERE id=? AND Estado='Activo'",uid);cache.set(uid,candidate&&sites(sql,candidate).some(x=>x.id===site)?{name:candidate.Nombre||candidate.Usuario,rights:permissions(candidate.Rol,blocked(sql,candidate))}:null);}
          const info=cache.get(uid);return info&&allowedCategory41(info.rights,category)?info.name:null;
        };
        const notifications=notifications41(sql,scope(sql,site),site,u,rights,data,owner,(action,ref)=>log(sql,actor,action,site,ref));
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        return finish({notifications});
      }
      if(op==="saveDelivery47"){
        const rights=permissions(u.Rol,blocked(sql,u));
        saveDelivery47(sql,scope(sql,site),site,u,rights,data);
        log(sql,actor,"Compromiso de entrega de compra",site,"OC-"+data.order);
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        return finish(response(sql,u,session,now));
      }
      if(op==="quoteFollowup46"){
        const rights=permissions(u.Rol,blocked(sql,u));
        quoteFollowup46(sql,scope(sql,site),site,u,rights,data);
        log(sql,actor,"Seguimiento comercial · "+data.kind,site,data.quote);
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        return finish(response(sql,u,session,now));
      }
      if(op==="careFollowup45"){
        const rights=permissions(u.Rol,blocked(sql,u));
        saveFollowup45(sql,scope(sql,site),site,u,rights,data);
        log(sql,actor,"Seguimiento visual · "+data.state,site,data.source);
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        return finish(response(sql,u,session,now));
      }
      if(op==="executive44"){
        const rights=permissions(u.Rol,blocked(sql,u));
        const board=executive44(sql,scope,sites(sql,u),site,u,rights,data);
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        return finish({board});
      }
      if(op==="saveGoal44"||op==="exampleGoals44"){
        const rights=permissions(u.Rol,blocked(sql,u));
        if(op==="exampleGoals44"){check(!realMode(),"Metas de ejemplo exclusivas de demostración");exampleGoals44(sql,site,u,rights,data,log);}else saveExecutiveGoal44(sql,site,u,rights,data,log);
        const board=executive44(sql,scope,sites(sql,u),site,u,rights,{month:data.month,scope:"local"});
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        return finish({board});
      }
      if (op === "report22") {
        const report=buildReport22(id=>scope(sql,id),sites(sql,u),site,permissions(u.Rol,blocked(sql,u)),data);
        write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
        if(data.format==="xlsx"||data.format==="pdf"){
          const download=export22(report,data.format);
          log(sql,actor,"Exportación reporte "+data.format.toUpperCase(),site,report.kind+" · "+report.from+" / "+report.to);
          return finish({download});
        }
        return finish({report});
      }
      if (op === "logout") {
        write("DELETE FROM sessions WHERE token=?", key);
        log(sql, actor, "Cierre de sesión", site);
        return finish({ login: true }, "");
      }
      if (op === "renewRescue") {
        const previous=get("SELECT * FROM factors WHERE uid=?",u.id);
        const step=previous&&matches(u,data.actual)&&validate(previous,data.code,now);
        if(!step){write("DELETE FROM sessions WHERE token=?",key);log(sql,actor,"Renovación de reserva rechazada",site);return finish({login:true,notice:"Verificación incorrecta. Ingresa nuevamente."},"");}
        check(typeof data.rescue==="string"&&/^[a-f0-9]{48}$/.test(data.rescue)&&digest(data.rescue)!==previous.rescue,"Genera un código de recuperación nuevo.");
        write("UPDATE factors SET rescue=?,last=? WHERE uid=?",digest(data.rescue),step,u.id);
        write("DELETE FROM sessions WHERE uid=?",u.id);
        log(sql,actor,"Código de recuperación renovado",site);
        return finish({login:true,notice:"Reserva actualizada. Espera el siguiente código para ingresar."},"");
      }
      if (op === "factor") {
        const previous=get("SELECT * FROM factors WHERE uid=?",u.id);
        if (!matches(u,data.actual) || (previous && !validate(previous,data.code,now))) {
          write("DELETE FROM sessions WHERE token=?",key);
          log(sql,actor,"Verificación rechazada",site);
          return finish({login:true,notice:"Verificación incorrecta. Ingresa nuevamente."},"");
        }
        if (previous) { check(!accountMfa42(sql,u),"El segundo factor es obligatorio para tu rol.");write("DELETE FROM factors WHERE uid=?",u.id); }
        else {
          check(typeof data.rescue==="string" && /^[a-f0-9]{48}$/.test(data.rescue),"Código de recuperación inválido");
          const [secret,step]=enroll(u.id,data.seed,data.code,now);
          write("INSERT INTO factors VALUES(?,?,?,?)",u.id,secret,step,digest(data.rescue));
        }
        write("DELETE FROM sessions WHERE uid=?",u.id);
        log(sql,actor,previous?"Segundo factor retirado":"Segundo factor activado",site);
        return finish({login:true,notice:previous?"Autenticador retirado.":"Autenticador activo. Espera el siguiente código para ingresar."},"");
      }
      if (op === "switch") {
        check(
          sites(sql, u).some((s) => s.id === data.site),
          "Sede no autorizada",
        );
        session.site = data.site;
        const next=load(scope(sql,data.site));for(const ref of expireReservations(scope(sql,data.site),next))log(sql,"Sistema","Reserva vencida · liberación automática",data.site,ref);
        write("UPDATE sessions SET site=? WHERE token=?", data.site, key);
        log(sql, actor, "Cambio de sede", data.site);
      } else if (op === "password") {
        if (!matches(u, data.actual)) {
          write("DELETE FROM sessions WHERE token=?", key);
          log(sql, actor, "Cambio de clave rechazado", site);
          return finish(
            { login: true, notice: "Clave incorrecta. Vuelve a ingresar." },
            "",
          );
        }
        check(data.actual !== data.nueva, "Elige una clave diferente");
        assign(sql, u.id, data.nueva, 0);
        log(sql, actor, "Cambio de clave", site);
        return finish(
          {
            login: true,
            notice: "Contraseña actualizada. Inicia sesión nuevamente.",
          },
          "",
        );
      } else if (op === "revoke") {
        const target = get("SELECT uid FROM sessions WHERE sid=?", data.sid);
        check(
          target && (admin(u) || target.uid === u.id),
          "Sesión no disponible",
        );
        write("DELETE FROM sessions WHERE sid=?", data.sid);
        log(sql, actor, "Sesión revocada", site, target.uid);
        if (data.sid === session.sid) return finish({ login: true }, "");
      } else if (["grant", "reset", "rename"].includes(op)) {
        check(admin(u), "Solo administración");
        if (op === "rename") {
          const name = String(data.name || "").trim();
          check(name && name.length < 120, "Nombre de empresa inválido");
          write("UPDATE companies SET name=? WHERE id=?", name, data.company);
          write(
            "UPDATE branch SET Nombre=? WHERE id IN (SELECT branch FROM sites WHERE company=?)",
            name,
            data.company,
          );
          log(sql, actor, "Empresa renombrada", site, data.company);
        } else {
          const target = get("SELECT * FROM user WHERE id=?", cmd.id);
          check(target && target.id !== u.id, "Cuenta no editable");
          if (op === "reset") assign(sql, target.id, data.nueva, 1);
          else {
            check(roles.includes(data.Rol), "Rol no válido");
            target.Rol = data.Rol;
            write("UPDATE user SET Rol=? WHERE id=?", target.Rol, target.id);
            grant(sql, target, data);
          }
          log(
            sql,
            actor,
            op === "reset"
              ? "Restablecimiento de clave"
              : "Permisos actualizados · " + target.Rol,
            site,
            target.id,
          );
        }
      } else {
        const rights=permissions(u.Rol,blocked(sql,u));
        const dedup=receipt(sql,u.id,site,cmd);
        if(dedup?.duplicate){
          check(rights[cmd.k]?.includes("read"),"Sin permiso para este módulo");
          write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
          return finish({...response(sql,u,session,now),duplicate:true});
        }
        let result;
        if(guarded24(cmd)&&(realMode()||cmd.propose===true||u.Rol==="Asistente contable")){
          const ref=propose24(sql,site,u,rights,cmd,current.version,c=>{const r=business(sql,session,u,{...c,version:current.version},rights);verifyCompanySerial27(sql,scope);return r;});
          log(sql,actor,"Solicitud de aprobación contable",site,ref);
          dedup?.record();
          return finish({...response(sql,u,session,now),proposed:true});
        }
        result=business(sql, session, u, cmd, rights);
        if(["stock","prod","purchase","sale","pos","adjust","transfer","lab","warranty"].includes(cmd.k))verifyCompanySerial27(sql,scope);
        dedup?.record();
        if(result?.download){
          write("UPDATE sessions SET last=? WHERE sid=?",now,session.sid);
          return finish(result);
        }
      }
    }
    write("UPDATE sessions SET last=? WHERE sid=?", now, session.sid);
    if(!cmd){
      // Release the writer after session heartbeat and automatic expiration.
      // A fresh WAL read snapshot revalidates authorization before loading the UI.
      sql.exec("COMMIT; PRAGMA query_only=ON; BEGIN");
      session=get("SELECT * FROM sessions WHERE token=? AND expiry>? AND last>?",key,now,now-1800000);
      u=session&&get("SELECT * FROM user WHERE id=? AND Estado='Activo'",session.uid);
      if(u)u=effectiveUser42(sql,u,session);
      if(!session||!u||!sessionModeValid(session.sid)||(accountMfa42(sql,u)&&!get("SELECT 1 FROM factors WHERE uid=?",u.id))||!sites(sql,u).some(x=>x.id===session.site))return finish({login:true},"");
      actor=u.Usuario;site=session.site;
    }
    return finish(response(sql, u, session, now), cookie);
  } catch (e) {
    if (sql.isTransaction) sql.exec("ROLLBACK");
    if(isBusy(e))return busyResponse();
    if (cmd) {try{log(sql, actor, "Solicitud rechazada", site);}catch(auditError){if(isBusy(auditError))return busyResponse();throw auditError;}}
    const internal = e.code || e instanceof TypeError;
    return {
      status: 400,
      body: {
        error: internal
          ? "Operación inválida. Revisa los campos y los registros duplicados."
          : e.message,
      },
    };
  } finally {
    sql.close();
  }
}
