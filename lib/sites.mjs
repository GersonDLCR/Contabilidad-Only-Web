import {installDelivery47,verifyDelivery47} from "./delivery47.mjs";
import {installQuote46,verifyQuote46} from "./quote46.mjs";
import {installCare45,verifyCare45} from "./care45.mjs";
import {installExecutive44,verifyExecutive44} from "./executive44.mjs";
import {installRoles42,verifyRoles42} from "./roles42.mjs";
import {installNotifications41} from './notifications41.mjs';
import {installNorm39,verifyNorm39} from "./norm39.mjs";
import {installCalendar38,verifyCalendar38} from "./clinical-more.mjs";
import {installPrivacy37,verifyPrivacy37} from "./privacy37.mjs";
import {installAssetFiscal36,verifyAssetFiscal36} from './asset-fiscal36.mjs';
import {installAdvanced35,verifyAdvanced35} from './advanced35.mjs';
import {installAdvanced34,verifyAdvanced34} from './advanced34.mjs';
import {installWork33,verifyWork33} from './work33.mjs';
import {installSales32,verifySales32} from './sales32.mjs';
import {installTreasury31,verifyTreasury31} from './treasury31.mjs';
import {installTreasury30,verifyTreasury30} from "./treasury30.mjs";
import {installPurchases29,verifyPurchases29} from "./purchases29.mjs";
import {installPurchases28,verifyPurchases28} from "./purchases28.mjs";
import {installInventory27,installTransit27,verifyInventory27,verifyTransit27,verifyCompanySerial27} from "./inventory27.mjs";
import {installInventory26,installTransfer26,verifyInventory26,verifyTransfer26} from "./inventory26.mjs";
import {installCatalog25,verifyCatalog25} from "./catalog25.mjs";
import {installApproval24,verifyApproval24} from "./accounting24.mjs";
import {installPayroll,verifyPayroll,installLabor40,verifyLabor40} from "./payroll.mjs";
import {installAdvanced,verifyAdvanced} from "./advanced-accounting.mjs";
import {installTaxMore,verifyFiscal} from "./tax-more.mjs";
import {installWork,verifyWork} from "./work-more.mjs";
import {installSales,verifySales} from "./sales-more.mjs";
import {installTreasury,verifyTreasury} from "./treasury-more.mjs";
import {installPurchases,verifyPurchases} from "./purchases-more.mjs";
import {installInventory,verifyInventory,installBranchTransfers,verifyBranchTransfers} from "./inventory-more.mjs";
import {installCatalogMore} from "./catalog-more.mjs";
import {installClinicalGlobal,installClinicalMore,verifyClinicalMore,verifyClinicalGlobal} from "./clinical-more.mjs";
import {installPeopleMore,verifyPeopleMore} from "./people-more.mjs";
import {installControls} from "./controls.mjs";
import { installProducts } from "./products.mjs";
import { isDeepStrictEqual } from "node:util";
import { installClinical } from "./clinical.mjs";
import { installPeople } from "./people.mjs";
import { installFinance } from "./finance-schema.mjs";
import { sqlParts } from "./schema.mjs";
import { connect, load, save, verify, verifyPhysical } from "./store.mjs";
import { initial, check } from "./core.mjs";
import { randomBytes } from "node:crypto";
export const migration = `
DELETE FROM sessions;
CREATE TABLE companies(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
CREATE TABLE sites(id INTEGER PRIMARY KEY,company INTEGER NOT NULL REFERENCES companies,branch TEXT UNIQUE NOT NULL REFERENCES branch);
CREATE TABLE access(uid TEXT NOT NULL REFERENCES user,site INTEGER NOT NULL REFERENCES sites,PRIMARY KEY(uid,site));
CREATE TABLE restrictions(uid TEXT NOT NULL REFERENCES user,permission TEXT NOT NULL,PRIMARY KEY(uid,permission));
CREATE TABLE security(uid TEXT PRIMARY KEY REFERENCES user,reset INTEGER NOT NULL DEFAULT 0);
CREATE TABLE attempts(name TEXT PRIMARY KEY,fails INTEGER NOT NULL,until_ms INTEGER NOT NULL);
CREATE TABLE events(id INTEGER PRIMARY KEY,at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,actor TEXT NOT NULL,action TEXT NOT NULL,site INTEGER,ref TEXT NOT NULL);
CREATE INDEX events_site ON events(site,id);
CREATE TRIGGER no_edit_events BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;
CREATE TRIGGER no_delete_events BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;
DROP TABLE sessions;
CREATE TABLE sessions(token TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES user(id),expiry INTEGER NOT NULL,site INTEGER NOT NULL REFERENCES sites,created INTEGER NOT NULL,last INTEGER NOT NULL,sid TEXT UNIQUE NOT NULL);
CREATE INDEX sessions_by_user ON sessions(uid);
PRAGMA user_version=3;`;
export function log(sql, actor, action, site = null, ref = "") {
  sql
    .prepare("INSERT INTO events(actor,action,site,ref) VALUES(?,?,?,?)")
    .run(actor, action, site, String(ref));
}
// Only internal SQL templates are qualified. User-entered values are always bound.
function qualify(id, statement) {
  check(Number.isSafeInteger(id) && id > 0, "Sede inválida");
  if (id === 1) return statement;
  return statement.replace(
    /\b(CREATE TABLE|CREATE UNIQUE INDEX|CREATE INDEX|REFERENCES|FROM|INTO|UPDATE|ON) ("[^"]+"|\w+)/g,
    (all, verb, key) => {
      const name = key.replaceAll('"', "");
      if (["CONFLICT", "user", "branch", "sessions", "SET", "specialists12"].includes(name))
        return all;
      return verb + ' "s' + id + "_" + name + '"';
    },
  );
}
export function scope(sql, id) {
  return {
    exec: (s) => sql.exec(s),
    prepare: (s) => sql.prepare(qualify(id, s)),
  };
}
// F3-02: indexes for actual accounting/stock queries, without altering records.
const indexes22 = [
  "CREATE INDEX move_concept_prod_warehouse22 ON move(Concepto,Producto,Almacén)",
  "CREATE INDEX reserve_product_state22 ON reserve(Producto,Estado)",
  "CREATE INDEX doc_kind_date22 ON doc(Documento,Fecha)",
  "CREATE INDEX purchase_pending22 ON purchase(Vence,Saldo) WHERE Saldo>0",
];
function installIndexes22(sql,id) {
  for (const statement of indexes22) sql.exec(qualify(id,statement));
}
export function installSite(sql, branch, company) {
  sql.prepare("INSERT OR IGNORE INTO companies(name) VALUES(?)").run(company);
  const id = sql
    .prepare(
      "INSERT INTO sites(company,branch) SELECT id,? FROM companies WHERE name=?",
    )
    .run(branch.id, company).lastInsertRowid;
  if (id !== 1) {
    for (const stmt of sqlParts) {
      if (
        stmt.startsWith("PRAGMA") ||
        /^CREATE TABLE ("user"|"branch"|sessions)|^CREATE INDEX sesiones_usuario/.test(
          stmt,
        )
      )
        continue;
      sql.exec(qualify(id, stmt));
    }
    const site = scope(sql, id);
    site
      .prepare("INSERT INTO control(id,version,n,origen) VALUES(1,0,0,'E03')")
      .run();
    const d = initial();
    d.warehouse.push({
      id: "WAREHOUSE-0001",
      Nombre: "Principal",
      Dirección: branch.Dirección || branch.Sede,
    });
    d.n = 1;
    save(site, d);
    if (sql.prepare("PRAGMA user_version").get().user_version >= 4)
      installFinance(sql, (s) => qualify(id, s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 5)
      installPeople(sql, (s) => qualify(id, s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 6) installClinical(sql, (s) => qualify(id, s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 7) installProducts(sql, (s) => qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 10) installControls(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 11) installPeopleMore(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 12) installClinicalMore(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 13) installCatalogMore(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 14) installInventory(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 15) installPurchases(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 16) installTreasury(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 17) installSales(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 18) installWork(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 19) installTaxMore(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 20) installAdvanced(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 21) installPayroll(sql,(s)=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 22) installIndexes22(sql,id);
    if (sql.prepare("PRAGMA user_version").get().user_version >= 25) installCatalog25(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 26) installInventory26(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 27) installInventory27(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 28) installPurchases28(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 29) installPurchases29(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 30) installTreasury30(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 31) installTreasury31(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 32) installSales32(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 33) installWork33(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 34) installAdvanced34(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 35) installAdvanced35(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 39) installNorm39(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 40) installLabor40(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 37) installPrivacy37(sql,s=>qualify(id,s));
    if (sql.prepare("PRAGMA user_version").get().user_version >= 36) installAssetFiscal36(sql,s=>qualify(id,s));
  }
  return id;
}
function upgrade(sql, fresh) {
  sql.exec(migration);
  const db = load(sql);
  for (const b of db.branch.reverse()) installSite(sql, b, b.Nombre);
  for (const u of db.user) {
    sql.prepare("INSERT INTO access VALUES(?,1)").run(u.id);
    sql.prepare("INSERT INTO security VALUES(?,?)").run(u.id, fresh ? 2 : 0);
    if (fresh)
      sql
        .prepare("UPDATE user SET hash=?,salt=? WHERE id=?")
        .run(
          randomBytes(32).toString("hex"),
          randomBytes(16).toString("hex"),
          u.id,
        );
  }
  log(
    sql,
    "Sistema",
    fresh ? "Instalación E03" : "Migración E03",
    1,
    "Sede principal",
  );
}
export const openDB = (dir = "data") =>
  connect(dir, (sql, fresh, version) => {
    if (version < 8) {
    if (version < 3) upgrade(sql, fresh);
    if (version < 7) for (const { id } of sql.prepare("SELECT id FROM sites").all()) {
      const local = scope(sql, id),
        before = load(local);
      if (version < 4) installFinance(sql, (s) => qualify(id, s));
      if (version < 5) installPeople(sql, (s) => qualify(id, s));
      if (version < 6) installClinical(sql, (s) => qualify(id, s));
      if (version < 7) installProducts(sql, (s) => qualify(id,s));
      const after = load(local);
      const originals = new Set(before.chart.map((x) => x.id));
      after.chart = after.chart.filter((x) => originals.has(x.id));
      check(
        isDeepStrictEqual(before, after),
        "No se conservaron los registros de la sede",
      );
      verify(local);
    }
    if (version < 7) log(sql, "Sistema", "Migración catálogo E07");
    sql.exec(`
ALTER TABLE events RENAME TO events_old;
DROP INDEX events_site;
DROP TRIGGER no_edit_events;
DROP TRIGGER no_delete_events;
CREATE TABLE events(id INTEGER PRIMARY KEY,at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,actor TEXT NOT NULL,action TEXT NOT NULL,site INTEGER REFERENCES sites(id),ref TEXT NOT NULL);
CREATE INDEX events_site ON events(site,id);
CREATE TRIGGER no_edit_events BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;
CREATE TRIGGER no_delete_events BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,'Historial protegido'); END;
INSERT INTO events(id,at,actor,action,site,ref)
 SELECT id,at,actor,action,site,ref FROM events_old;
DROP TABLE events_old;
CREATE INDEX sessions_expiry ON sessions(expiry);
CREATE INDEX sessions_last ON sessions(last);
PRAGMA user_version=8;`);
    log(sql, "Sistema", "F2-02 · Migración v8");
    }
    if (version < 9) {
    sql.exec("CREATE TABLE factors(uid TEXT PRIMARY KEY REFERENCES user(id), secret BLOB NOT NULL, last INTEGER NOT NULL, rescue TEXT); PRAGMA user_version=9");
    log(sql, "Sistema", "F2-03 · Migración v9");
    }
    if (version < 10) {
    for (const {id} of sql.prepare("SELECT id FROM sites").all()) installControls(sql,(s)=>qualify(id,s));
    sql.exec("PRAGMA user_version=10");
    log(sql,"Sistema","F2-04 · Migración v10");
    }
    if(version<11){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installPeopleMore(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=11");
      log(sql,"Sistema","F2-06 · Migración v11");
    }
    if(version<12){
      installClinicalGlobal(sql);
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installClinicalMore(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=12");
      log(sql,"Sistema","F2-07 · Migración v12");
    }
    if(version<13){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installCatalogMore(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=13");
      log(sql,"Sistema","F2-08 · Migración v13");
    }
    if(version<14){
      installBranchTransfers(sql);
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installInventory(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=14");
      log(sql,"Sistema","F2-09 · Migración v14");
    }
    if(version<15){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installPurchases(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=15");
      log(sql,"Sistema","F2-10 · Migración v15");
    }
    if(version<16){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installTreasury(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=16");
      log(sql,"Sistema","F2-11 · Migración v16");
    }
    if(version<17){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installSales(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=17");
      log(sql,"Sistema","F2-12 · Migración v17");
    }
    if(version<18){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installWork(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=18");log(sql,"Sistema","F2-13 · Migración v18");
    }
    if(version<19){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installTaxMore(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=19");log(sql,"Sistema","F2-14 · Migración v19");
    }
    if(version<20){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installAdvanced(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=20");log(sql,"Sistema","F2-15 · Migración v20");
    }
    if(version<21){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installPayroll(sql,(s)=>qualify(id,s));
      sql.exec("PRAGMA user_version=21");log(sql,"Sistema","F2-16 · Migración v21");
    }
    if(version<22){
      for(const {id} of sql.prepare("SELECT id FROM sites").all()) installIndexes22(sql,id);
      sql.exec("PRAGMA user_version=22");log(sql,"Sistema","F3-02 · Migración v22 (índices)");
    }
    if(version<23){
      sql.exec("CREATE TABLE request23(uid TEXT NOT NULL REFERENCES user(id),site INTEGER NOT NULL REFERENCES sites(id),request TEXT NOT NULL,fingerprint TEXT NOT NULL,stamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(uid,site,request)) WITHOUT ROWID, STRICT");
      sql.exec("PRAGMA user_version=23");log(sql,"Sistema","F3-04 · Migración v23 (idempotencia)");
    }
    if(version<24){installApproval24(sql);sql.exec("PRAGMA user_version=24");log(sql,"Sistema","F3-04-R · Migración v24 (aprobaciones)");}
    if(version<25){for(const {id} of sql.prepare("SELECT id FROM sites").all())installCatalog25(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=25");log(sql,"Sistema","F3-05 · Migración v25 (catálogo)");}
    if(version<26){for(const {id} of sql.prepare("SELECT id FROM sites").all())installInventory26(sql,s=>qualify(id,s));installTransfer26(sql);sql.exec("PRAGMA user_version=26");log(sql,"Sistema","F3-06 · Migración v26 (inventario)");}
    if(version<27){for(const {id} of sql.prepare("SELECT id FROM sites").all())installInventory27(sql,s=>qualify(id,s));installTransit27(sql);sql.exec("PRAGMA user_version=27");log(sql,"Sistema","F3-06-R · Migración v27");}
    if(version<28){for(const {id} of sql.prepare("SELECT id FROM sites").all())installPurchases28(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=28");log(sql,"Sistema","F3-07 · Migración v28");}
    if(version<29){for(const {id} of sql.prepare("SELECT id FROM sites").all())installPurchases29(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=29");log(sql,"Sistema","F3-07-R · Migración v29");}
    if(version<30){for(const {id} of sql.prepare("SELECT id FROM sites").all())installTreasury30(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=30");log(sql,"Sistema","F3-08 · Migración v30");}
    if(version<31){for(const {id} of sql.prepare("SELECT id FROM sites").all())installTreasury31(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=31");log(sql,"Sistema","F3-08-R · Migración v31");}
    if(version<32){for(const {id} of sql.prepare("SELECT id FROM sites").all())installSales32(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=32");log(sql,"Sistema","F3-09 · Migración v32");}
    if(version<33){for(const {id} of sql.prepare("SELECT id FROM sites").all())installWork33(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=33");log(sql,"Sistema","F3-10 · Migración v33");}
    if(version<34){for(const {id} of sql.prepare("SELECT id FROM sites").all())installAdvanced34(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=34");log(sql,"Sistema","F3-11 · Migración v34");}
    if(version<35){for(const {id} of sql.prepare("SELECT id FROM sites").all())installAdvanced35(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=35");log(sql,"Sistema","F3-11-R · Migración v35");}
    if(version<36){for(const {id} of sql.prepare("SELECT id FROM sites").all())installAssetFiscal36(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=36");log(sql,"Sistema","F3-11-R2 · Migración v36");}
    if(version<37){for(const {id} of sql.prepare("SELECT id FROM sites").all())installPrivacy37(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=37");log(sql,"Sistema","F3-12 · Migración v37");}
    if(version<38){installCalendar38(sql);sql.exec("PRAGMA user_version=38");log(sql,"Sistema","F3-13 · Migración v38");}
    if(version<39){for(const {id} of sql.prepare("SELECT id FROM sites").all())installNorm39(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=39");log(sql,"Sistema","F3-14 · Migración v39");}
    if(version<40){for(const {id} of sql.prepare("SELECT id FROM sites").all())installLabor40(sql,s=>qualify(id,s));sql.exec("PRAGMA user_version=40");log(sql,"Sistema","F3-15 · Migración v40");}
    if(version<41){installNotifications41(sql);sql.exec("PRAGMA user_version=41");log(sql,"Sistema","F3-17 · Migración v41");}
    if(version<42){installRoles42(sql);sql.exec("PRAGMA user_version=42");log(sql,"Sistema","F4-03-R · Migración v42 (perfiles y preferencias)");}
    if(version<43){installExecutive44(sql);sql.exec("PRAGMA user_version=43");log(sql,"Sistema","F4-04 · Migración v43 (metas gerenciales)");}
    if(version<44){installCare45(sql);sql.exec("PRAGMA user_version=44");log(sql,"Sistema","F4-05 · Migración v44 (seguimiento de atención)");}
    if(version<45){installQuote46(sql);sql.exec("PRAGMA user_version=45");log(sql,"Sistema","F4-06 · Migración v45 (seguimiento comercial)");}
    if(version<46){installDelivery47(sql);sql.exec("PRAGMA user_version=46");log(sql,"Sistema","F4-07 · Migración v46 (compromisos de entrega)");}
    verifyAll(sql);
  });
export function verifyAll(sql) {
  if (sql.prepare("PRAGMA user_version").get().user_version === 2)
    return verify(sql);
  verifyPhysical(sql);
  if(sql.prepare("PRAGMA user_version").get().user_version>=42)verifyRoles42(sql);
  if(sql.prepare("PRAGMA user_version").get().user_version>=43)verifyExecutive44(sql);
  if(sql.prepare("PRAGMA user_version").get().user_version>=44)verifyCare45(sql,scope);
  if(sql.prepare("PRAGMA user_version").get().user_version>=45)verifyQuote46(sql,scope);
  if(sql.prepare("PRAGMA user_version").get().user_version>=46)verifyDelivery47(sql,scope);
  if(sql.prepare("PRAGMA user_version").get().user_version>=24)verifyApproval24(sql);
  if(sql.prepare("PRAGMA user_version").get().user_version>=26)verifyTransfer26(sql);
  if(sql.prepare("PRAGMA user_version").get().user_version>=27){verifyTransit27(sql,scope);verifyCompanySerial27(sql,scope);}
  if(sql.prepare("PRAGMA user_version").get().user_version>=14)verifyBranchTransfers(sql,scope);
  if(sql.prepare("PRAGMA user_version").get().user_version>=12)verifyClinicalGlobal(sql);
  if(sql.prepare("PRAGMA user_version").get().user_version>=38)verifyCalendar38(sql);
  const fiscalSeries = new Set();
  for (const { id } of sql.prepare("SELECT id FROM sites").all()) {
    const site = scope(sql, id);
    verify(site, false);
    if(sql.prepare("PRAGMA user_version").get().user_version>=25)verifyCatalog25(site,load(site));
    if(sql.prepare("PRAGMA user_version").get().user_version>=26)verifyInventory26(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=27)verifyInventory27(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=14)verifyInventory(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=15)verifyPurchases(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=28)verifyPurchases28(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=29)verifyPurchases29(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=30)verifyTreasury30(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=31)verifyTreasury31(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=32)verifySales32(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=33)verifyWork33(site,load(site));
    if(sql.prepare("PRAGMA user_version").get().user_version>=34)verifyAdvanced34(site,load(site));
    if(sql.prepare("PRAGMA user_version").get().user_version>=35)verifyAdvanced35(site,load(site));
    if(sql.prepare("PRAGMA user_version").get().user_version>=39)verifyNorm39(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=37)verifyPrivacy37(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=36)verifyAssetFiscal36(site,load(site));
    if(sql.prepare("PRAGMA user_version").get().user_version>=16)verifyTreasury(site,load(site));
    if(sql.prepare("PRAGMA user_version").get().user_version>=17)verifySales(site,load(site));
    if(sql.prepare("PRAGMA user_version").get().user_version>=18)verifyWork(site,load(site));
    if(sql.prepare("PRAGMA user_version").get().user_version>=21)verifyPayroll(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=40)verifyLabor40(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=20)verifyAdvanced(site,load(site),sql.prepare("PRAGMA user_version").get().user_version>=34);
    if(sql.prepare("PRAGMA user_version").get().user_version>=19){verifyFiscal(site,load(site));for(const r of site.prepare("SELECT ruc,prefix FROM fiscal_series19").all()){const key=r.ruc+"|"+r.prefix;check(!fiscalSeries.has(key),"Serie fiscal repetida entre sedes");fiscalSeries.add(key);}}
    if(sql.prepare("PRAGMA user_version").get().user_version>=11)verifyPeopleMore(site);
    if(sql.prepare("PRAGMA user_version").get().user_version>=12)verifyClinicalMore(sql,id);
    if (sql.prepare("PRAGMA user_version").get().user_version >= 5)
      check(
        !site
          .prepare("SELECT id FROM pac EXCEPT SELECT person FROM profiles5")
          .get(),
        "Ficha incompleta",
      );
    if (sql.prepare("PRAGMA user_version").get().user_version >= 4) {
      for (const query of [
        "SELECT id FROM journal EXCEPT SELECT jid FROM parts4",
        "SELECT id FROM books4 EXCEPT SELECT book FROM parts4",
        "SELECT id FROM journal WHERE Total<=0 OR Debe=Haber",
      ])
        check(
          !site.prepare(query).get(),
          "Inconsistencia contable en sede " + id,
        );
      const pending = new Map(
        site
          .prepare(
            "SELECT id,Saldo FROM sale UNION ALL SELECT id,Saldo FROM purchase UNION ALL SELECT id,Saldo FROM expense",
          )
          .all()
          .map((row) => [row.id, row.Saldo]),
      );
      for (const row of site
        .prepare("SELECT operation,pending FROM foreign4")
        .all())
        check(
          pending.has(row.operation) && Boolean(pending.get(row.operation)) === Boolean(row.pending),
          "Saldo USD incoherente en " + row.operation,
        );
    }
  }
}
