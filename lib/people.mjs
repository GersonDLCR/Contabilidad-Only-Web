import {rucChecksum} from "./people-helpers.mjs";
import { check } from "./core.mjs";
import { today, kin } from "./catalog.mjs";
export const ddl5 = [
  "CREATE TABLE profiles5(person TEXT PRIMARY KEY REFERENCES pac(id),kind TEXT NOT NULL,channel TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1))) STRICT",
  "CREATE TABLE links5(id INTEGER PRIMARY KEY,patient TEXT NOT NULL REFERENCES pac(id),contact TEXT NOT NULL REFERENCES pac(id),relation TEXT NOT NULL,payer INTEGER NOT NULL CHECK(payer IN(0,1)),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,actor TEXT NOT NULL,CHECK(patient<>contact)) STRICT",
  "CREATE UNIQUE INDEX pair5 ON links5(patient,contact) WHERE active=1",
  "CREATE UNIQUE INDEX payer5 ON links5(patient) WHERE active=1 AND payer=1",
];
export function installPeople(sql, q) {
  for (const s of ddl5) sql.exec(q(s));
  sql.exec(
    q(
      "INSERT INTO profiles5(person,kind,channel) SELECT id,CASE WHEN length(Documento)>0 THEN 'Otro' ELSE 'Sin documento' END,'Sin preferencia' FROM pac",
    ),
  );
}
const norm = (v) =>
  String(v || "")
    .toUpperCase()
    .replace(/[\s.-]/g, "");
const nameKey = (v) => String(v || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
export function possibleDuplicates(person, rows) {
  const name = nameKey(person.Nombre);
  return rows.filter(p => p.id !== person.id && name && nameKey(p.Nombre) === name && person.Nacimiento && p.Nacimiento === person.Nacimiento && (!person.Documento || !p.Documento || norm(person.Documento) === norm(p.Documento)));
}
function identity(data, d, id, prev) {
  const doc = String(data.Documento || "")
      .trim()
      .toUpperCase(),
    kind =
      data.Identificación ?? prev?.kind ?? (doc ? "Otro" : "Sin documento");
  const patterns = {
    "Sin documento": /^$/,
    DNI: /^\d{8}$/,
    RUC: /^(10|15|16|17|20)\d{9}$/,
    CE: /^[A-Z0-9]{6,12}$/,
    Pasaporte: /^[A-Z0-9]{5,15}$/,
    Otro: /^[A-Z0-9][A-Z0-9 .-]{0,39}$/,
  };
  const old = d.pac.find((p) => p.id === id);
  const same =
    old &&
    String(old.Documento || "")
      .trim()
      .toUpperCase() === doc &&
    kind === prev?.kind;
  if (!same) {
    check(
      Object.hasOwn(patterns, kind) && patterns[kind].test(doc) && (kind!=="RUC" || rucChecksum(doc)),
      "Revisa el tipo y número de documento",
    );
    check(
      !doc ||
        !d.pac.some((p) => p.id !== id && norm(p.Documento) === norm(doc)),
      "Ya existe una ficha con este documento en la sede",
    );
  }
  if (data.Tipo === "Empresa") {
    check(
      kind === "RUC" || (same && old.Tipo === "Empresa"),
      "Una empresa requiere RUC",
    );
    check(!data.Nacimiento, "La empresa no lleva fecha de nacimiento");
    check(
      !id ||
        !["agenda", "rx", "order"].some((k) =>
          d[k].some((r) => r.Paciente === id),
        ),
      "Una persona con historial de atención no puede convertirse en empresa",
    );
  }
  if (data.Nacimiento) {
    const date = new Date(data.Nacimiento + "T00:00:00Z");
    check(/^\d{4}-\d{2}-\d{2}$/.test(data.Nacimiento) && Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === data.Nacimiento, "Fecha de nacimiento inválida");
  }
  check(
    !data.Nacimiento || data.Nacimiento <= today(),
    "La fecha de nacimiento no puede ser futura",
  );
  check(
    !data.Correo || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.Correo),
    "Correo inválido",
  );
  check(
    !data.Teléfono ||
      (/^\+?[\d ()-]+$/.test(data.Teléfono) &&
        /^\d{6,15}$/.test(data.Teléfono.replace(/\D/g, ""))),
    "Teléfono inválido",
  );
  const channel = data.Canal ?? prev?.channel ?? "Sin preferencia";
  check(
    ["Sin preferencia", "Teléfono", "WhatsApp", "Correo"].includes(channel),
    "Canal inválido",
  );
  if (channel !== "Sin preferencia")
    check(
      String(data[channel === "Correo" ? "Correo" : "Teléfono"] || "").trim(),
      "Completa el medio de contacto elegido",
    );
  data.Documento = doc;
  return { kind, channel };
}
export function peoplePost(sql, d, cmd, user, rights, save) {
  const { k, id, data = {}, op = "save" } = cmd;
  const profile = (person) =>
    sql.prepare("SELECT * FROM profiles5 WHERE person=?").get(person);
  const active = (person) => {
    check(profile(person)?.active, "Selecciona una ficha activa de esta sede");
    return d.pac.find((r) => r.id === person);
  };
  const touch = (id) => {
    sql.prepare("UPDATE control SET version=version+1 WHERE id=1").run();
    return { id };
  };
  if (k === "family") {
    if (op === "toggle") {
      check(/^VIN-[1-9]\d*$/.test(id), "Identificador incorrecto");
      check(
        sql
          .prepare("UPDATE links5 SET active=0 WHERE id=? AND active=1")
          .run(Number(String(id).slice(4))).changes,
        "Vínculo no disponible",
      );
      return touch(id);
    }
    check(
      op === "save" && !id && kin.includes(data.Vínculo),
      "Vínculo inválido",
    );
    const a = data.Paciente,
      b = data.Contacto;
    check(a !== b, "Selecciona dos fichas distintas");
    check(active(a).Tipo !== "Empresa", "El paciente debe ser una persona");
    const other = active(b);
    check(
      (other.Tipo === "Empresa") === (data.Vínculo === "Empresa"),
      "Usa el vínculo Empresa para una empresa",
    );
    check(
      !sql
        .prepare(
          "SELECT id FROM links5 WHERE active=1 AND ((patient=? AND contact=?) OR (patient=? AND contact=?))",
        )
        .get(a, b, b, a),
      "Estas fichas ya están vinculadas",
    );
    const payer = data.Pagador === true;
    if (payer)
      check(
        !sql
          .prepare(
            "SELECT id FROM links5 WHERE patient=? AND payer=1 AND active=1",
          )
          .get(a),
        "Finaliza primero el vínculo del pagador habitual",
      );
    const row = sql
      .prepare(
        "INSERT INTO links5(patient,contact,relation,payer,actor) VALUES(?,?,?,?,?)",
      )
      .run(a, b, data.Vínculo, +payer, user.Usuario);
    return touch("VIN-" + row.lastInsertRowid);
  }
  if (k === "pac") {
    if(id)check(!sql.prepare("SELECT source FROM aliases11 WHERE source=?").get(id),"Ficha consolidada: consulta la ficha principal");
    if (op === "toggle") {
      check(profile(id), "Ficha inexistente");
      if(profile(id).active) check(!sql.prepare("SELECT id FROM representation11 WHERE revoked IS NULL AND valid_until>=? AND (patient=? OR representative=?)").get(today(),id,id),"Finaliza primero las representaciones vigentes");
      check(
        !sql
          .prepare(
            "SELECT id FROM links5 WHERE active=1 AND (patient=? OR contact=?)",
          )
          .get(id, id),
        "Finaliza sus vínculos activos antes de archivar",
      );
      sql
        .prepare("UPDATE profiles5 SET active=1-active WHERE person=?")
        .run(id);
      return touch(id);
    }
    if (id) {
      const old = d.pac.find((p) => p.id === id);
      if(old && (old.Tipo==="Empresa")!==(data.Tipo==="Empresa")) check(!sql.prepare("SELECT id FROM representation11 WHERE patient=? OR representative=?").get(id,id) && !sql.prepare("SELECT id FROM consent11 WHERE person=?").get(id),"La ficha tiene historial de representación o consentimiento");
      if (old && (old.Tipo === "Empresa") !== (data.Tipo === "Empresa"))
        check(
          !sql
            .prepare(
              "SELECT id FROM links5 WHERE active=1 AND (patient=? OR contact=?)",
            )
            .get(id, id),
          "Finaliza los vínculos antes de cambiar entre empresa y persona",
        );
    }
    if (!rights.rx.length)
      data.Notas = d.pac.find((p) => p.id === id)?.Notas || "";
    const { kind, channel } = identity(data, d, id, id && profile(id));
    const r = save();
    sql
      .prepare(
        "INSERT INTO profiles5(person,kind,channel) VALUES(?,?,?) ON CONFLICT(person) DO UPDATE SET kind=excluded.kind,channel=excluded.channel",
      )
      .run(r.id, kind, channel);
    return r;
  }
  if (k === "order" && op === "save" && !id) {
    const sale = d.sale.find((s) => s.id === data.Venta);
    if (sale)
      check(
        active(sale.Paciente).Tipo !== "Empresa",
        "Selecciona una venta a una persona",
      );
  }
  if (
    op === "save" &&
    ["agenda", "rx", "pos", "quote", "reserve"].includes(k)
  ) {
    const p = active(data.Paciente);
    if (["agenda", "rx"].includes(k) || data.Receta || data.Entrega)
      check(p.Tipo !== "Empresa", "Elige una persona para la atención");
    if (["pos", "quote"].includes(k) && data.Responsable) {
      active(data.Responsable);
      check(
        data.Responsable !== data.Paciente,
        "Para pago propio deja el responsable vacío",
      );
    }
  }
  return save();
}
export function peopleView(sql, d, rights) {
  const profiles = new Map(
    sql
      .prepare("SELECT * FROM profiles5")
      .all()
      .map((p) => [p.person, p]),
  );
  for (const p of d.pac) {
    const f = profiles.get(p.id);
    Object.assign(p, {
      Identificación: f.kind,
      Canal: f.channel,
      Estado: f.active ? "Activo" : "Archivado",
      Coincidencias: possibleDuplicates(p, d.pac).map(x => x.id),
    });
  }
  if (rights.family.length)
    d.family = sql
      .prepare("SELECT * FROM links5 ORDER BY id DESC")
      .all()
      .map((l) => ({
        id: "VIN-" + l.id,
        Paciente: l.patient,
        Contacto: l.contact,
        Vínculo: l.relation,
        Pagador: l.payer ? "Habitual" : "—",
        Estado: l.active ? "Activo" : "Finalizado",
        Registro: l.created + " UTC",
        Usuario: l.actor,
      }));
}
