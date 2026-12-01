/* ═══════════════════════════════════════════════════════════════════
   ABURRIMIENTO TV — almacenamiento en el propio aparato
   · localStorage: progreso, favoritos, listas, historial, fichas.
   · IndexedDB: la carpeta elegida (para no tener que buscarla cada
     vez, en los navegadores que lo permiten) y las portadas sacadas
     de un fotograma.
   Nada de esto sale del aparato: no hay servidor.
   ═══════════════════════════════════════════════════════════════════ */

import { validarEstado } from './nucleo.js';

export const CLAVE_LS = 'aburrimiento_tv_v1';

export function cargarEstado() {
  try { return validarEstado(JSON.parse(localStorage.getItem(CLAVE_LS) || 'null')); }
  catch { return validarEstado(null); }
}

export function guardarEstado(estado) {
  try { localStorage.setItem(CLAVE_LS, JSON.stringify(estado)); return true; }
  catch { return false; }
}

let dbPromesa = null;
function abrirDB() {
  if (!('indexedDB' in globalThis)) return Promise.resolve(null);
  if (!dbPromesa) {
    dbPromesa = new Promise(resolve => {
      try {
        const req = indexedDB.open('aburrimiento-tv', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('carpetas')) db.createObjectStore('carpetas');
          if (!db.objectStoreNames.contains('portadas')) db.createObjectStore('portadas');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  return dbPromesa;
}

async function operar(almacen, modo, fn) {
  const db = await abrirDB();
  if (!db) return undefined;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(almacen, modo);
      const req = fn(tx.objectStore(almacen));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => resolve(undefined);
      tx.onabort = () => resolve(undefined);
    } catch { resolve(undefined); }
  });
}

export const leer = (almacen, clave) => operar(almacen, 'readonly', s => s.get(clave));
export const escribir = (almacen, clave, valor) => operar(almacen, 'readwrite', s => s.put(valor, clave));
export const borrar = (almacen, clave) => operar(almacen, 'readwrite', s => s.delete(clave));
export const vaciar = almacen => operar(almacen, 'readwrite', s => s.clear());
