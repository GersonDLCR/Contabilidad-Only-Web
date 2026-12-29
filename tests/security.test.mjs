import test from "node:test";
import {randomBytes} from "node:crypto";
import {demoPasswords} from "../lib/security-config.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {today} from "../lib/catalog.mjs";
import { execute } from "../lib/security.mjs";
import { openDB, verifyAll } from "../lib/sites.mjs";
import { connect, load } from "../lib/store.mjs";
const randomTest=()=>"Test.E03-"+randomBytes(16).toString("hex");
const key=randomTest(),temp=randomTest(),newKey=randomTest();
function base(t) {
  const dir = mkdtempSync(join(tmpdir(), "mena-e03-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function start(t) {
  const dir = base(t);
  const call = (cmd, token = "", now) => execute(cmd, token, dir, now);
  assert.ok(call(null).body.setup);
  call({ op: "setup", Clave: key });
  const session = (Usuario = "admin", Clave = key, nueva) => {
    const init = call({ op: "login", Usuario, Clave, nueva });
    assert.ok(init.cookie, init.body.error);
    const req = (cmd, now) =>
      call(
        cmd
          ? {
              site: req.body.me.site,
              sid: req.body.me.sid,
              version: req.body.db.version,
              ...cmd,
            }
          : null,
        init.cookie,
        now,
      );
    function send(cmd, now) {
      const result = req(cmd, now);
      if (result.body.me) req.body = result.body;
      return result;
    }
    req.body = init.body;
    send.info = () => req.body;
    return send;
  };
  const admin = session();
  function user(deny = [], sites = [1]) {
    const r = admin({
      k: "user",
      data: {
        Nombre: "Usuario local",
        Usuario: "prueba",
        Rol: "Ventas",
        Clave: temp,
        deny,
        sites,
      },
    });
    assert.ok(r.body.db, r.body.error);
    return r.body.db.user.find((u) => u.Usuario === "prueba").id;
  }
  return { admin, call, session, user, dir };
}
test("E03 · actualización E02, invalidación de sesiones y rotación de contraseña anterior", (t) => {
  const dir = base(t),
    s = connect(dir),
    old = load(s);
  s.prepare("INSERT INTO sessions VALUES('antigua',?,?)").run(
    old.user[0].id,
    Date.now() + 100000,
  );
  s.close();
  const db = openDB(dir);
  try {
    const migrated = load(db);
    assert.deepEqual(migrated.chart.slice(0, old.chart.length), old.chart);
    assert.ok(migrated.chart.length >= 100);
    assert.deepEqual({ ...migrated, chart: old.chart }, old);
    assert.equal(db.prepare("SELECT count(*) n FROM sessions").get().n, 0);
    verifyAll(db);
  } finally {
    db.close();
  }
  const cmd = { op: "login", Usuario: "admin", Clave: demoPasswords[0] };
  assert.equal(execute(cmd, "", dir).body.rotate, true);
  assert.ok(execute({ ...cmd, nueva: key }, "", dir).cookie);
  assert.equal(execute(cmd, "", dir).status, 401);
});
test("E03 · dos empresas y dos sedes de una misma empresa no comparten ventas, inventario ni pacientes", (t) => {
  const { admin, user, session, dir } = start(t);
  for (const [Nombre, Sede] of [
    ["Óptica Mena", "Sede 2"],
    ["Otra", "Centro"],
  ])
    assert.equal(admin({ k: "branch", data: { Nombre, Sede } }).status, 200);
  const p = admin.info().me.places;
  assert.equal(p[0].company, p[1].company);
  assert.notEqual(p[0].company, p[2].company);
  const old = admin.info().db.pac.length;
  assert.equal(
    admin({ op: "switch", data: { site: 2 } }).body.db.pac.length,
    0,
  );
  assert.equal(admin({ site: 1, k: "pac", data: {} }).status, 400);
  assert.equal(
    admin({
      k: "pac",
      data: {
        Nombre: "Paciente 2",
        Tipo: "Paciente",
        Consentimiento: "Registrado",
      },
    }).status,
    200,
  );
  const prod = admin({
    k: "prod",
    data: {
      Nombre: "Armazón",
      SKU: "OP-001",
      Categoría: "Montura",
      Stock: 3,
      Precio: 150,
      Costo: 72,
      Imagen: "Sin foto",
    },
  });
  assert.equal(prod.status, 200, prod.body.error);
  const sale = admin({
    k: "pos",
    data: {
      Paciente: admin.info().db.pac[0].id,
      Fecha: today(),
      Documento: "Boleta",
      Yape: 50,
      Detalle: [{ product: prod.body.db.prod[0].id, q: 1 }],
    },
  });
  assert.equal(sale.status, 200, sale.body.error);
  assert.equal(admin(null).body.db.prod[0].Stock, 2);
  assert.equal(
    admin({ op: "switch", data: { site: 3 } }).body.db.sale.length,
    0,
  );
  assert.equal(
    admin({ op: "switch", data: { site: 1 } }).body.db.pac.length,
    old,
  );
  user([], [2]);
  const limited = session("prueba", temp, newKey);
  assert.equal(limited.info().me.places.length, 1);
  assert.equal(limited.info().db.pac[0].Nombre, "Paciente 2");
  assert.equal(limited({ op: "switch", data: { site: 1 } }).status, 400);
  const db = openDB(dir);
  try {
    verifyAll(db);
  } finally {
    db.close();
  }
});
test("E03 · lectura restringida y autorización real en el servidor", (t) => {
  const { session, user, admin } = start(t);
  const uid = user(["pac.create", "sale.refund", "pos.discount"]);
  const v = session("prueba", temp, newKey),
    { db } = v.info();
  assert.deepEqual(db.user, []);
  assert.deepEqual(db.rx, []);
  assert.equal(db.prod[0].Costo, undefined);
  assert.equal(
    v({
      k: "pac",
      data: { Nombre: "X", Tipo: "Paciente", Consentimiento: "Registrado" },
    }).status,
    400,
  );
  assert.equal(
    v({ k: "sale", id: db.sale[0].id, op: "refund", data: { Medio: "Yape" } })
      .status,
    400,
  );
  assert.equal(v({ k: "pos", data: { Descuento: 10 } }).status, 400);
  assert.equal(v({ op: "reset", id: uid, data: { nueva: key } }).status, 400);
  assert.equal(
    admin({
      op: "grant",
      id: uid,
      data: { sites: [1], Rol: "Optometría", deny: [] },
    }).status,
    200,
  );
  assert.equal(v(null).body.login, true);
  assert.equal(session("prueba", newKey).info().me.Rol, "Optometría");
});
test("E03 · revocación selectiva, caducidad y cambio de clave", (t) => {
  const { session, admin } = start(t),
    second = session();
  assert.equal(
    admin({ op: "revoke", data: { sid: second.info().me.sid } }).status,
    200,
  );
  assert.ok(second(null).body.login);
  const third = session();
  assert.ok(third(null, Date.now() + 1800001).body.login);
  const current = session();
  assert.ok(
    current({ op: "password", data: { actual: key, nueva: newKey } }).body
      .login,
  );
  assert.equal(session("admin", newKey).info().me.Usuario, "admin");
});
test("E03 · límite de intentos y bitácora sin secretos", (t) => {
  const { call, admin, dir } = start(t);
  for (let i = 0; i < 5; i++)
    assert.equal(
      call({ op: "login", Usuario: "admin", Clave: "errónea" }).status,
      401,
    );
  assert.equal(call({ op: "login", Usuario: "admin", Clave: key }).status, 429);
  assert.ok(
    call({ op: "login", Usuario: "admin", Clave: key }, "", Date.now() + 900001)
      .cookie,
  );
  assert.ok(!JSON.stringify(admin(null).body).includes("errónea"));
  const s = openDB(dir);
  try {
    assert.throws(() => s.exec("DELETE FROM events"), /protegido/);
  } finally {
    s.close();
  }
});
test("E03 · recuperación de copia, credenciales temporales y suspensión", async (t) => {
  const { admin, dir, session, call, user } = start(t);
  const id = user();
  const temporary = call({ op: "login", Usuario: "prueba", Clave: temp });
  assert.equal(temporary.body.account, "prueba");
  assert.equal(
    call({ op: "login", Usuario: "prueba", Clave: temp, nueva: temp }).status,
    400,
  );
  const employee = session("prueba", temp, newKey);
  assert.equal(admin({ op: "reset", id, data: { nueva: temp } }).status, 200);
  assert.equal(employee(null).body.login, true);
  assert.equal(admin({ op: "toggle", id, k: "user" }).status, 200);
  assert.equal(
    call({ op: "login", Usuario: "prueba", Clave: temp }).status,
    401,
  );
  const copy = base(t);
  const s = openDB(dir);
  try {
    s.prepare("VACUUM INTO ?").run(join(copy, "mena.sqlite"));
  } finally {
    s.close();
  }
  const restored = openDB(copy);
  try {
    restored.exec("DELETE FROM sessions");
    verifyAll(restored);
    assert.equal(
      restored.prepare("SELECT count(*) n FROM sessions").get().n,
      0,
    );
    assert.equal(load(restored).sale.length, admin.info().db.sale.length);
  } finally {
    restored.close();
  }
});
test("E05 · datos de identidad, duplicados y archivado reversible", (t) => {
  const { admin } = start(t);
  const data = {
    Nombre: "Marina Demo",
    Tipo: "Paciente",
    Identificación: "DNI",
    Documento: "00000013",
    Consentimiento: "Pendiente",
  };
  const add = (extra) => admin({ k: "pac", data: { ...data, ...extra } });
  for (const invalid of [
    { Documento: "3" },
    { Nacimiento: "2999-01-01" },
    { Correo: "invalido" },
    { Canal: "WhatsApp" },
    { Tipo: "Empresa" },
  ])
    assert.equal(add(invalid).status, 400);
  const p = add({}).body.db.pac[0];
  assert.equal(p.Documento, data.Documento);
  assert.equal(
    add({ Identificación: "Otro", Documento: "0000-0013" }).status,
    400,
  );
  const toggle = () =>
    admin({ k: "pac", id: p.id, op: "toggle" }).body.db.pac[0].Estado;
  assert.equal(toggle(), "Archivado");
  assert.equal(
    admin({
      k: "agenda",
      data: {
        Paciente: p.id,
        Fecha: "2026-01-01",
        Hora: "08:00",
        Servicio: "Control",
        Profesional: "Eva",
      },
    }).status,
    400,
  );
  assert.equal(toggle(), "Activo");
});
test("E05 · vínculos y conservación del responsable de venta", (t) => {
  const { admin } = start(t),
    d = admin.info().db;
  const [a, b, c] = d.pac.map((p) => p.id);
  const link = (Paciente, Contacto, Pagador = true) =>
    admin({
      k: "family",
      data: { Paciente, Contacto, Pagador, Vínculo: "Madre" },
    });
  assert.equal(link(a, a).status, 400);
  const l = link(a, b).body.db.family[0];
  assert.equal(link(b, a).status, 400);
  assert.equal(link(a, c).status, 400);
  assert.equal(admin({ k: "pac", op: "toggle", id: b }).status, 400);
  const data = {
    Paciente: a,
    Responsable: b,
    Fecha: new Date().toISOString().slice(0, 10),
    Detalle: [
      { product: d.prod.find((p) => p.Nombre === "Nilo negro").id, q: 1 },
    ],
    Documento: "Boleta",
  };
  const s = admin({ k: "pos", data }).body.db.sale[0];
  assert.equal(s.Responsable, b);
  assert.equal(
    admin({ k: "family", op: "toggle", id: l.id }).body.db.family[0].Estado,
    "Finalizado",
  );
  const after = link(a, c).body.db;
  assert.equal(after.sale[0].Responsable, b);
  assert.equal(after.sale[0].Saldo, 18000);
});
test("E05 · Ventas conserva las notas privadas sin leerlas y respeta restricciones", (t) => {
  const { admin, user, session } = start(t);
  user(["family.read"]);
  const p = admin({
    k: "pac",
    data: {
      Nombre: "Rosa Demo",
      Tipo: "Paciente",
      Consentimiento: "Pendiente",
      Notas: "Privado",
    },
  }).body.db.pac[0];
  const v = session("prueba", temp, newKey);
  const rec = v.info().db.pac[0];
  assert.equal(rec.Notas, undefined);
  assert.deepEqual(v.info().me.rights.family, []);
  assert.equal(
    v({
      k: "pac",
      id: p.id,
      data: { ...rec, Teléfono: "999999999", Notas: "cambio" },
    }).status,
    200,
  );
  assert.equal(admin(null).body.db.pac[0].Notas, "Privado");
});
test("E05 · contactos de otra sede y aislamiento de vínculos", (t) => {
  const { admin } = start(t);
  const other = admin.info().db.pac[0].id;
  admin({ k: "branch", data: { Nombre: "Óptica Mena", Sede: "Sur" } });
  admin({ op: "switch", data: { site: 2 } });
  const add = (Nombre) =>
    admin({
      k: "pac",
      data: { Nombre, Tipo: "Paciente", Consentimiento: "Pendiente" },
    }).body.db.pac[0].id;
  const Paciente = add("Carla"),
    Contacto = add("Pablo");
  const bind = (c) =>
    admin({
      k: "family",
      data: { Paciente, Contacto: c, Vínculo: "Padre", Pagador: true },
    });
  assert.equal(bind(other).status, 400);
  assert.equal(bind(Contacto).body.db.family.length, 1);
  assert.equal(
    admin({ op: "switch", data: { site: 1 } }).body.db.family.length,
    0,
  );
});

test('E06 · atención vinculada, inmutable, privada y persistente', t => {
  const {admin, user, session, dir}=start(t);
  const d=admin.info().db, p=d.pac[0], a=d.agenda.find(a=>a.Paciente===p.id);
  const send=(cmd)=>{const r=admin(cmd); assert.ok(r.body.db,r.body.error);return r.body.db;};
  for(const Estado of ['Confirmada','En sala','Atendida']) send({k:'agenda',op:'state',id:a.id,data:{Estado}});
  const data={Paciente:p.id,Cita:a.id,Fecha:a.Fecha,Profesional:a.Profesional,Motivo:'Control',Hallazgos:'Evaluación visual',Plan:'Seguimiento'};
  const row=send({k:'clinical',data}).clinical[0];
  assert.equal(row.Cita,a.id);
  assert.ok(admin({k:'clinical',id:row.id,data}).body.error);
  assert.ok(admin({k:'clinical',data:{...data,Paciente:d.pac.find(x=>x.id!==p.id).id}}).body.error);
  assert.ok(admin({k:'agenda',op:'state',id:a.id,data:{Estado:'Programada'}}).body.error);
  user(); const sales=session('prueba',temp,newKey);
  assert.equal(sales.info().db.clinical.length,0);
  assert.ok(sales({k:'clinical',data}).body.error);
  const sql=openDB(dir); assert.equal(sql.prepare('SELECT count(*) AS n FROM clinical6').get().n,1); verifyAll(sql); sql.close();
});

test('E07 · variantes, precios, códigos y estado comercial', t=>{
 const {admin,dir}=start(t);
 const data={Nombre:'Montura prueba',SKU:'E07-A',Código:'789123',Categoría:'Montura',Precio:100,Costo:30,Stock:0,Imagen:'Sin foto',Familia:'Modelo A',Variante:'Negro',Unidad:'Unidad',Activo:'Sí',Mayorista:80,Convenio:90};
 const a=admin({k:'prod',data}); assert.equal(a.status,200,a.body.error);
 const p=a.body.db.prod.find(p=>p.SKU===data.SKU); assert.equal(p.Mayorista,8000); assert.equal(p.HistorialPrecios.length,1);
 assert.equal(admin({k:'prod',data:{...data,SKU:'E07-B'}}).status,400);
 assert.equal(admin({k:'prod',data:{...data,SKU:'E07-B',Código:'789124'}}).status,400);
 const b=admin({k:'prod',id:p.id,data:{...data,Precio:110,Activo:'No'}});assert.equal(b.status,200,b.body.error);
 const updated=b.body.db.prod.find(x=>x.id===p.id);assert.equal(updated.HistorialPrecios.length,2);assert.equal(updated.Activo,'No');
 const sql=openDB(dir);assert.equal(sql.prepare('PRAGMA user_version').get().user_version,43);verifyAll(sql);sql.close();
});
test("E03-R · permiso de exportación independiente de lectura", (t) => {
  const { user, session } = start(t);
  user(["prod.export"]);
  const r = session("prueba", temp, newKey).info().me.rights;
  assert.ok(r.prod.includes("read"));
  assert.ok(!r.prod.includes("export"));
});
test("E03-R · intentos con usuarios inexistentes comparten límite", (t) => {
  const { call, dir } = start(t);
  for (let i=0;i<5;i++) assert.equal(call({op:"login",Usuario:"fantasma"+i,Clave:"incorrecta"}).status,401);
  assert.equal(call({op:"login",Usuario:"otro",Clave:"incorrecta"}).status,429);
  assert.ok(call({op:"login",Usuario:"admin",Clave:key}).cookie);
  const db = openDB(dir);
  try { assert.equal(db.prepare("SELECT count(*) n FROM attempts").get().n,1); } finally { db.close(); }
});
test("E05-R · coincidencias de identidad sin fusión automática y fechas reales", (t) => {
  const { admin } = start(t);
  const data = {Nombre:"Ángela Demo",Tipo:"Paciente",Identificación:"Sin documento",Documento:"",Nacimiento:"2000-02-29",Consentimiento:"Pendiente"};
  assert.equal(admin({k:"pac",data:{...data,Nacimiento:"2001-02-29"}}).status,400);
  const a=admin({k:"pac",data}); assert.equal(a.status,200);
  const id=a.body.db.pac[0].id;
  const b=admin({k:"pac",data:{...data,Nombre:"Angela Demo"}}); assert.equal(b.status,200);
  assert.ok(b.body.db.pac[0].Coincidencias.includes(id));
  assert.equal(b.body.db.pac.find(p=>p.id===id).Estado,"Activo");
});

test('E06-R · intervalos de 30 minutos y atención única por cita', t => {
 const {admin}=start(t); const d=admin.info().db, p=d.pac[0];
 const data={Paciente:p.id,Fecha:'2090-01-01',Hora:'10:00',Servicio:'Control',Profesional:'Dra. Álvarez',Notas:''};
 const first=admin({k:'agenda',data}); assert.equal(first.status,200,first.body.error);
 const a=first.body.db.agenda.find(x=>x.Fecha===data.Fecha);
 assert.equal(admin({k:'agenda',data:{...data,Hora:'10:29'}}).status,400);
 assert.equal(admin({k:'agenda',data:{...data,Hora:'10:15',Paciente:d.pac[1].id,Profesional:'dra. alvarez'}}).status,400);
 assert.equal(admin({k:'agenda',data:{...data,Hora:'10:30'}}).status,200);
 assert.equal(admin({k:'agenda',data:{...data,Hora:'23:45'}}).status,400);
 for(const Estado of ['Confirmada','En sala','Atendida']) assert.equal(admin({k:'agenda',op:'state',id:a.id,data:{Estado}}).status,200);
 const clinical={Paciente:p.id,Cita:a.id,Fecha:a.Fecha,Profesional:a.Profesional,Motivo:'Control',Hallazgos:'Evaluación',Plan:'Seguimiento'};
 assert.equal(admin({k:'clinical',data:clinical}).status,200);
 assert.equal(admin({k:'clinical',data:clinical}).status,400);
});

test('E07-R · precio especial calculado en servidor y permiso de descuento', t => {
 const {admin,user,session}=start(t);
 const a=admin({k:'prod',data:{Nombre:'Servicio especial',SKU:'E07-R-A',Código:'E07-R-A',Categoría:'Servicio',Precio:100,Costo:0,Stock:0,Imagen:'Sin foto',Unidad:'Servicio',Mayorista:80,Convenio:90}});
 assert.equal(a.status,200,a.body.error);
 const d=a.body.db,p=d.prod.find(p=>p.SKU==='E07-R-A');
 const Fecha=new Date().toISOString().slice(0,10);
 const data={Paciente:d.pac[0].id,Fecha,Vigencia:Fecha,Detalle:[{product:p.id,q:2,Precio:1}],ListaPrecio:'Mayorista'};
 const b=admin({k:'quote',data});assert.equal(b.status,200,b.body.error);assert.equal(b.body.db.quote[0].Total,16000);
 const c=admin({k:'quote',data:{...data,ListaPrecio:'Convenio'}});assert.equal(c.status,200,c.body.error);assert.equal(c.body.db.quote[0].Total,18000);
 assert.equal(admin({k:'quote',data:{...data,ListaPrecio:'Inventado'}}).status,400);
 user(['quote.discount']);const sales=session('prueba',temp,newKey);assert.equal(sales({k:'quote',data}).status,400);
});

test("F2-08 · lista automática, promociones inclusivas y atributos persistentes", t=>{
 const {admin,user,session}=start(t);
 const Fecha=today();
 const next=new Date(Date.parse(Fecha)+86400000).toISOString().slice(0,10),prev=new Date(Date.parse(Fecha)-86400000).toISOString().slice(0,10);
 const pData={Nombre:"Montura F208",SKU:"F208-1",Código:"F208-1",Categoría:"Montura",Precio:100,Costo:30,Stock:0,Imagen:"Sin foto",Unidad:"Unidad",Mayorista:80,Convenio:90,Material:"Acetato",Color:"Verde",Calibre:"52",Puente:"18",Varilla:"140",UnidadesCaja:6,UnidadesPar:2,Promoción:70,InicioPromo:Fecha,FinPromo:Fecha};
 let a=admin({k:"prod",data:pData});assert.equal(a.status,200,a.body.error);
 const p=a.body.db.prod.find(p=>p.SKU==="F208-1");assert.equal(p.Material,"Acetato");assert.equal(p.Promoción,7000);
 const pc=admin({k:"pac",data:{Nombre:"Cliente lista F208",Tipo:"Cliente",Identificación:"Sin documento",Consentimiento:"Pendiente",ListaPreferida:"Mayorista"}});
 assert.equal(pc.status,200,pc.body.error);const patient=pc.body.db.pac[0];
 assert.equal(patient.ListaPreferida,"Mayorista");
 const data={Paciente:patient.id,Fecha,Vigencia:Fecha,Detalle:[{product:p.id,q:2,Precio:1}],ListaPrecio:"Automática"};
 a=admin({k:"quote",data});assert.equal(a.status,200,a.body.error);assert.equal(a.body.db.quote[0].Total,14000);assert.equal(a.body.db.quote[0].ListaPrecio,"Mayorista");
 a=admin({k:"quote",data:{...data,Fecha:next,Vigencia:next}});assert.equal(a.status,200,a.body.error);assert.equal(a.body.db.quote[0].Total,16000);
 assert.equal(admin({k:"prod",id:p.id,data:{...pData,FinPromo:prev}}).status,400);
 user(["quote.discount"]);const sales=session("prueba",temp,newKey);assert.equal(sales({k:"quote",data}).status,400);
});

test("F2-08 · conversion congela oferta y rechaza manipulación",t=>{
 const {admin,dir}=start(t);
 const Fecha=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Lima"}).format(new Date());
 const pData={Nombre:"Servicio F208",SKU:"F208-2",Código:"F208-2",Categoría:"Servicio",Precio:100,Costo:0,Stock:0,Imagen:"Sin foto",Unidad:"Servicio",Convenio:80};
 let a=admin({k:"prod",data:pData});assert.equal(a.status,200,a.body.error);
 const p=a.body.db.prod.find(x=>x.SKU==="F208-2"),patient=a.body.db.pac[0];
 const data={Paciente:patient.id,Fecha,Vigencia:Fecha,Detalle:[{product:p.id,q:2}],Descuento:5,ListaPrecio:"Convenio"};
 a=admin({k:"quote",data});assert.equal(a.status,200,a.body.error);const q=a.body.db.quote[0];assert.equal(q.Total,15500);
 a=admin({k:"prod",id:p.id,data:{...pData,Precio:150,Convenio:120}});assert.equal(a.status,200,a.body.error);
 const c={k:"pos",source:q.id,data:{...data,Documento:"Ticket",ListaPrecio:"Público"}};
 assert.equal(admin({...c,data:{...c.data,Descuento:0}}).status,400);
 assert.equal(admin({...c,data:{...c.data,Detalle:[{product:p.id,q:1}]}}).status,400);
 assert.equal(admin({...c,data:{...c.data,Moneda:"USD"}}).status,400);
 a=admin(c);assert.equal(a.status,200,a.body.error);const v=a.body.db.sale[0];
 assert.equal(v.Total,q.Total);assert.equal(v.Detalle[0].Precio,8000);assert.equal(v.ListaPrecio,"Convenio");assert.equal(v.CotizaciónOrigen,q.id);
 assert.equal(a.body.db.quote.find(x=>x.id===q.id).Estado,"Convertida");
 assert.equal(admin(c).status,400);
 const sql=openDB(dir);verifyAll(sql);sql.close();
});

test("F2-08 · compra en caja conserva cantidad original y stock base",t=>{
 const {admin,dir}=start(t);
 const Fecha=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Lima"}).format(new Date());
 const a=admin({k:"prod",data:{Nombre:"Montura cajas",SKU:"F208-3",Código:"F208-3",Categoría:"Montura",Precio:100,Costo:20,Stock:0,Imagen:"Sin foto",Unidad:"Unidad",UnidadesCaja:6}});
 assert.equal(a.status,200,a.body.error);const p=a.body.db.prod.find(x=>x.SKU==="F208-3");
 const data={Fecha,Proveedor:a.body.db.vendor[0].id,Producto:p.id,Cantidad:2,Total:240,Factura:"F208-CAJA",Vence:Fecha,UnidadCompra:"Caja"};
 const b=admin({k:"purchase",data});assert.equal(b.status,200,b.body.error);
 const purchase=b.body.db.purchase[0];assert.equal(purchase.Cantidad,12);assert.equal(purchase.CantidadCompra,2);assert.equal(purchase.FactorCompra,6);assert.equal(b.body.db.prod.find(x=>x.id===p.id).Stock,12);
 assert.equal(admin({k:"purchase",data:{...data,Factura:"F208-PAR",UnidadCompra:"Par"}}).status,400);
 const sql=openDB(dir);verifyAll(sql);sql.close();
});

test("F2-08 · convenio habitual y prioridad explícita del paciente",t=>{
 const {admin}=start(t);
 const basic={Identificación:"Sin documento",Consentimiento:"Pendiente"};
 let a=admin({k:"pac",data:{...basic,Nombre:"Paciente convenio",Tipo:"Cliente"}});assert.equal(a.status,200,a.body.error);const p=a.body.db.pac[0];
 a=admin({k:"pac",data:{...basic,Nombre:"Empresa convenio",Tipo:"Empresa",Identificación:"RUC",Documento:"20987654326",ListaPreferida:"Convenio"}});
 assert.equal(a.status,200,a.body.error);const e=a.body.db.pac[0];
 a=admin({k:"family",data:{Paciente:p.id,Contacto:e.id,Vínculo:"Empresa",Pagador:true}});
 assert.equal(a.status,200,a.body.error);assert.equal(a.body.db.pac.find(x=>x.id===p.id).ListaAutomática,"Convenio");
 a=admin({k:"pac",id:p.id,data:{...basic,Nombre:p.Nombre,Tipo:"Cliente",ListaPreferida:"Público"}});
 assert.equal(a.status,200,a.body.error);assert.equal(a.body.db.pac.find(x=>x.id===p.id).ListaAutomática,"Público");
});

test("F2-08 · candidatos históricos sin fusión y corrección auditada",t=>{
 const {admin,dir}=start(t);
 const data={Nombre:"Montura duplicada",SKU:"F208-D1",Código:"F208-C1",Categoría:"Montura",Precio:100,Costo:30,Stock:0,Imagen:"Sin foto"};
 let a=admin({k:"prod",data});assert.equal(a.status,200,a.body.error);const p=a.body.db.prod[0];
 a=admin({k:"prod",data:{...data,SKU:"F208-D2",Código:"F208-C2"}});assert.equal(a.status,200,a.body.error);const p2=a.body.db.prod[0];
 const sql=openDB(dir);sql.prepare('UPDATE prod SET Código=? WHERE id=?').run(" f208-c1 ",p2.id);sql.close();
 a=admin(null);assert(a.body.db.prod.find(x=>x.id===p.id).DuplicadosCatálogo.length);
 a=admin({k:"prod",id:p2.id,data:{...data,SKU:"F208-D2",Código:"F208-C2"}});assert.equal(a.status,200,a.body.error);
 assert.equal(a.body.db.prod.find(x=>x.id===p.id).DuplicadosCatálogo.length,0);
 assert(a.body.db.prod.some(x=>x.id===p2.id));
});
