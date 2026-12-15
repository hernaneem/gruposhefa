// ─────────────────────────────────────────────────────────────────────────────
//  PRUEBAS DEL CATÁLOGO DE EMPRESAS
//  Se corren con: npm test
//  La prueba importante es la última: hace cumplir la regla de que ni la razón
//  social ni los datos internos del Excel pueden llegar a una página pública.
// ─────────────────────────────────────────────────────────────────────────────

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { empresas } from '../src/data/empresas.js';
import { NOMBRES_PROHIBIDOS, DATOS_PROHIBIDOS, PATRONES_PROHIBIDOS } from '../src/data/prohibidos.js';

const CAMPOS_TEXTO = ['slug', 'titulo', 'etiqueta', 'resumen', 'icono'];
const CAMPOS_LISTA = ['descripcion', 'ofrece'];

test('hay exactamente doce empresas', () => {
  assert.equal(empresas.length, 12);
});

test('cada contacto opcional tiene datos completos y válidos', () => {
  const conContacto = empresas.filter((item) => item.contacto);
  assert.ok(conContacto.length > 0, 'debe haber al menos una empresa con contacto propio para validar');
  for (const empresa of conContacto) {
    const { nombre, ubicacion, correo, telefono } = empresa.contacto;
    assert.equal(typeof nombre, 'string', `${empresa.slug}: contacto.nombre debe ser texto`);
    assert.ok(nombre.trim(), `${empresa.slug}: contacto.nombre está vacío`);
    assert.equal(typeof ubicacion, 'string', `${empresa.slug}: contacto.ubicacion debe ser texto`);
    assert.ok(ubicacion.trim(), `${empresa.slug}: contacto.ubicacion está vacío`);
    assert.equal(typeof correo.usuario, 'string', `${empresa.slug}: contacto.correo.usuario debe ser texto`);
    assert.ok(correo.usuario.trim(), `${empresa.slug}: contacto.correo.usuario está vacío`);
    assert.equal(typeof correo.dominio, 'string', `${empresa.slug}: contacto.correo.dominio debe ser texto`);
    assert.ok(correo.dominio.trim(), `${empresa.slug}: contacto.correo.dominio está vacío`);
    assert.match(`${correo.usuario}@${correo.dominio}`, /^[^\s@]+@[^\s@]+\.[^\s@]+$/, `${empresa.slug}: contacto.correo no es válido`);
    assert.match(telefono.lada, /^\+52 \d{2,3}$/, `${empresa.slug}: contacto.telefono.lada no tiene el formato +52 y 2 o 3 cifras`);
    assert.equal(
      `${telefono.lada}${telefono.numero}`.replace(/\D/g, '').length,
      12,
      `${empresa.slug}: contacto.telefono debe sumar 12 cifras con lada`,
    );
  }
});

test('empresas.js no publica el correo ni las cifras completas del contacto', () => {
  const fuente = readFileSync(new URL('../src/data/empresas.js', import.meta.url), 'utf8');
  for (const empresa of empresas.filter((item) => item.contacto)) {
    const { correo, telefono } = empresa.contacto;
    const correoCompleto = `${correo.usuario}@${correo.dominio}`;
    const cifrasLada = telefono.lada.replace(/\D/g, '');
    const telefonoNacional = `${cifrasLada.slice(2)}${telefono.numero}`.replace(/\D/g, '');
    const telefonoCompleto = `${cifrasLada}${telefono.numero}`.replace(/\D/g, '');
    assert.ok(!fuente.includes(correoCompleto), `${empresa.slug}: empresas.js contiene el correo completo`);
    assert.ok(!fuente.includes(telefonoNacional), `${empresa.slug}: empresas.js contiene las cifras nacionales completas`);
    assert.ok(!fuente.includes(telefonoCompleto), `${empresa.slug}: empresas.js contiene el teléfono completo con lada`);
  }
});

test('cada empresa trae todos sus campos con contenido', () => {
  for (const empresa of empresas) {
    for (const campo of CAMPOS_TEXTO) {
      assert.equal(typeof empresa[campo], 'string', `${empresa.slug}: ${campo} debe ser texto`);
      assert.ok(empresa[campo].length > 0, `${empresa.slug}: ${campo} está vacío`);
    }
    for (const campo of CAMPOS_LISTA) {
      assert.ok(Array.isArray(empresa[campo]), `${empresa.slug}: ${campo} debe ser lista`);
      assert.ok(empresa[campo].length > 0, `${empresa.slug}: ${campo} está vacía`);
    }
  }
});

test('los slugs son únicos y válidos para una URL', () => {
  const vistos = new Set();
  for (const empresa of empresas) {
    assert.match(
      empresa.slug,
      /^[a-z0-9]+(-[a-z0-9]+)*$/,
      `${empresa.slug}: solo minúsculas, números y guiones medios, sin acentos`,
    );
    assert.ok(!vistos.has(empresa.slug), `slug repetido: ${empresa.slug}`);
    vistos.add(empresa.slug);
  }
});

// Las pruebas de otrasEmpresas() se quitaron junto con esa función: las
// landings por empresa ya no se enlazan entre sí.

// ── La regla que no se puede romper ──────────────────────────────────────────
// La lista vive en src/data/prohibidos.js, compartida con el verificador.

test('el contenido no filtra razones sociales ni datos internos', () => {
  for (const empresa of empresas) {
    // Todo el texto que se va a renderizar. El slug queda fuera a propósito:
    // ahí sí vive el nombre de la empresa, es la URL.
    const textoOriginal = [
      empresa.titulo,
      empresa.etiqueta,
      empresa.resumen,
      ...empresa.descripcion,
      ...empresa.ofrece,
      ...(empresa.contacto ? [empresa.contacto.nombre, empresa.contacto.ubicacion] : []),
    ].join(' ');
    const texto = textoOriginal.toLowerCase();

    for (const prohibido of [...NOMBRES_PROHIBIDOS, ...DATOS_PROHIBIDOS]) {
      assert.ok(
        !texto.includes(prohibido.toLowerCase()),
        `${empresa.slug}: el contenido público contiene "${prohibido}"`,
      );
    }

    // Además de la lista literal, el contenido no puede traer nada con FORMA
    // de RFC o de CLABE, aunque no sea ninguno de los que el catálogo conoce
    // (por ejemplo, el RFC de un cliente pegado por error en el copy). Se usa
    // textoOriginal, sin pasar a minúsculas: un RFC real siempre se escribe
    // en mayúsculas, y el patrón de RFC solo reconoce mayúsculas.
    //
    // Se usa String#match, no patron.test(): los patrones llevan la bandera
    // "g", y con "g" ese método conserva lastIndex entre llamadas. Como el
    // mismo objeto de patrón se reutiliza en cada vuelta de este for (uno por
    // empresa), usar test() aquí arrastraría el lastIndex de una empresa a la
    // siguiente y se saltaría coincidencias reales de forma intermitente.
    // match() siempre reinicia lastIndex a 0 antes de buscar.
    for (const { nombre, patron } of PATRONES_PROHIBIDOS) {
      const coincidencias = textoOriginal.match(patron);
      assert.ok(
        !coincidencias,
        `${empresa.slug}: el contenido público contiene algo con forma de ${nombre} ("${coincidencias?.[0]}")`,
      );
    }
  }
});

test('prohibidos.js no contiene ningún RFC ni CLABE en texto plano', () => {
  // El propio archivo que define los patrones tiene que pasar su propio
  // filtro. Esta prueba es la que evita que alguien vuelva a pegar un RFC o
  // una CLABE reales "solo por esta vez, ya los voy a quitar después": si lo
  // hace, npm test se rompe antes de que ese commit llegue a ningún lado.
  const fuente = readFileSync(new URL('../src/data/prohibidos.js', import.meta.url), 'utf8');

  for (const { nombre, patron } of PATRONES_PROHIBIDOS) {
    const coincidencias = fuente.match(patron);
    assert.ok(
      !coincidencias,
      `src/data/prohibidos.js contiene algo con forma de ${nombre} en texto plano: "${coincidencias?.[0]}"`,
    );
  }
});
