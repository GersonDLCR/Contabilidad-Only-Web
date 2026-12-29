// Explicit compatible assignments. Never merge rights of multiple profiles.
const compatible={
 "Recepcionista":["Vendedor"],
 "Vendedor":["Recepcionista"],
 "Optometría":["Recepcionista"],
 "Auxiliar de almacén":["Técnico de laboratorio"],
 "Técnico de laboratorio":["Auxiliar de almacén"],
};
export const additionalRolesFor=role=>Object.hasOwn(compatible,role)?[...compatible[role]]:[];
export const compatibleRole=(base,additional)=>additionalRolesFor(base).includes(additional);
