import { rutaPorRol } from './ruta-por-rol';

describe('rutaPorRol', () => {
  it('envía a cada rol a su portada', () => {
    expect(rutaPorRol('user')).toBe('/mis-articulos');
    expect(rutaPorRol('moderator')).toBe('/moderacion');
    expect(rutaPorRol('admin')).toBe('/administracion');
  });
});
