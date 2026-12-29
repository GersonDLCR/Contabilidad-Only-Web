// Profiles are explicit allowlists, not inheritance from the global administrator.
// Existing roles are kept unchanged as compatibility profiles.
const read = 'read export';
const view = Object.fromEntries;
const reads = (keys) => view(keys.split(' ').filter(Boolean).map(k=>[k,read]));
const profile = (description, primary, readOnly, actions = {}) => ({
  description, primary:primary.split(' '), actions:{...reads(readOnly), ...actions},
});
export const specialistProfiles = {
  'Gerente general': profile('Supervisión de resultados y decisiones; sin registro ni modificación de operaciones.',
    'report due margin alerts lab', 'home sale doc purchase vendor prod stock commission staff attendance due report flow analysis alerts margin journal books trial ledger budget cash pay treasury bank asset lab order',
    {report:read+' consolidate20'}),
  'Administrador de sucursal': profile('Coordina operación y aprobaciones de las sedes asignadas, sin administrar cuentas globales.',
    'purchase order stock cash sale', 'home agenda pac family delivery order lab warranty pos quote sale prod stock reserve warehouse transfer move adjust vendor purchase cash pay bank treasury due expense fund budget chart journal books trial rates rules review ledger period asset doc sire staff attendance commission report flow analysis alerts margin audit',
    {agenda:read+' create edit state',order:read+' create edit state',sale:read+' refund manageCredit managePromotion',purchase:read+' approvePurchase returnPurchase',stock:read+' approveCount manageInventory26',transfer:read+' interbranch',lab:read+' manageWork qualityWork costWork',warranty:read+' manageWork qualityWork costWork',cash:read,report:read+' consolidate20 manageGoals44'}),
  'Asistente contable': profile('Prepara registros contables y revisiones sin cierre, pagos o aprobación de asientos.',
    'journal trial review doc', 'home sale prod stock move vendor purchase cash pay bank treasury due expense fund budget chart journal ledger books trial rates rules review period asset doc sire report flow analysis alerts margin',
    {journal:read+' create',rates:read+' create'}),
  'Tesorero': profile('Gestiona cuentas y conciliaciones, pagos y fondos; no administra usuarios ni emite ventas.',
    'treasury due bank fund', 'home pac sale purchase vendor cash pay bank treasury due expense fund chart journal ledger books staff commission flow',
    {sale:read+' pay customerCredit',purchase:read+' pay supplierCredit',pay:read+' toggle',treasury:read+' manageBank reconcileBank operateTreasury',fund:read+' create',journal:read,commission:read+' settlePayroll'}),
  'Cajero': profile('Opera caja y cobra ventas; no autoriza devoluciones, descuentos ni altas de productos.',
    'cash sale pay due', 'home pac sale cash pay due doc', {cash:read+' create toggle',sale:read+' pay'}),
  'Recursos humanos': profile('Gestiona fichas laborales, contratos, asistencia y preparación de nómina, sin pagos.',
    'staff attendance commission', 'home staff attendance commission', {staff:read+' create edit managePersonnel',attendance:read+' create edit manageAttendance',commission:read+' managePayroll'}),
  'Encargado de compras': profile('Solicita, compara y recibe compras a crédito; no aprueba sus propias solicitudes ni paga.',
    'purchase vendor prod stock', 'home vendor purchase prod stock warehouse move', {vendor:read+' create edit',purchase:read+' requestPurchase create'}),
  'Encargado de almacén': profile('Supervisa stock y traslados, aprueba conteos de auxiliares y controla partidas.',
    'stock transfer move warehouse', 'home prod stock warehouse transfer move reserve alerts purchase vendor adjust',
    {stock:read+' approveCount manageInventory26',warehouse:read+' create edit',transfer:read+' create interbranch'}),
  'Auxiliar de almacén': profile('Registra conteos y movimientos internos; sin ajustes directos ni aprobación.',
    'stock transfer move', 'home prod stock warehouse transfer move reserve', {stock:read+' count',transfer:read+' create'}),
  'Recepcionista': profile('Gestiona citas y contactos, sin acceso a recetas ni expedientes clínicos.',
    'agenda pac delivery', 'home agenda pac family delivery order', {agenda:read+' create edit state',pac:read+' create edit identity consent represent reminder',family:read+' create toggle'}),
  'Técnico de laboratorio': profile('Ejecuta trabajos y registra avances; no aprueba calidad ni costos extraordinarios.',
    'order lab warranty delivery', 'home order lab warranty delivery prod stock', {order:read+' state',lab:read+' state productionSpec',warranty:read+' state'}),
  'Auditor': profile('Consulta evidencia y operaciones de las sedes autorizadas; ningún permiso de escritura.',
    'audit review journal trial', 'home audit sale purchase vendor prod stock move cash pay bank treasury due expense fund budget chart journal books trial rates rules review ledger period asset doc report flow analysis alerts margin',
    {report:read+' consolidate20'}),
  'Vendedor': profile('Registra cotizaciones y ventas pendientes de cobro; el cajero confirma el dinero.',
    'pos quote sale reserve', 'home agenda pac family order delivery lab warranty pos quote sale prod stock reserve staff doc',
    {pac:read+' create edit identity consent represent',pos:read+' create discount',quote:read+' create edit state discount',order:read+' create',reserve:read+' create toggle'}),
};
export const legacyRoles=['Administrador','Ventas','Optometría','Contabilidad','Contador físico'];
export const allRoles=[...legacyRoles,...Object.keys(specialistProfiles)];
export const isSpecialist=(role)=>Object.hasOwn(specialistProfiles,role);
export function roleActions(role,k){
  return isSpecialist(role) ? (specialistProfiles[role].actions[k]||'').split(' ').filter(Boolean):null;
}
export const roleDescriptions={
  Administrador:'Superadministrador global: acceso a todas las empresas, sedes y cuentas.',
  Ventas:'Perfil comercial combinado anterior; para equipos separados utiliza Vendedor y Cajero.',
  Optometría:'Optometrista: atención clínica y evaluación de calidad.',
  Contabilidad:'Contador: registros, tributación y controles financieros.',
  'Contador físico':'Cuenta exclusiva de conteo ciego; sin visibilidad de stock teórico.',
  ...Object.fromEntries(Object.entries(specialistProfiles).map(([name,p])=>[name,p.description])),
};

// Technicians execute production; optical supervision and delivery confirm the final states.
export function canAdvanceRole(role,k,state){
  if(role!=="Técnico de laboratorio")return true;
  if(k==="order")return ["En laboratorio","En montaje","Control de calidad"].includes(state);
  if(k==="lab")return ["En fabricación","Observado"].includes(state);
  if(k==="warranty")return ["En revisión","Reproceso"].includes(state);
  return true;
}
