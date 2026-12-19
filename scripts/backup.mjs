import { snapshot } from '../lib/db-maintenance.mjs';
const path = 'data/respaldos/Mena-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite';
console.log('Copia verificada sin sesiones en', snapshot('data/mena.sqlite', path));
