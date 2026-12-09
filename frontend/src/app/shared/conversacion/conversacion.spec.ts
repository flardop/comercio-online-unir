import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Conversacion, MensajeVista } from './conversacion';

describe('Conversacion', () => {
  function preparar() {
    TestBed.configureTestingModule({
      imports: [Conversacion],
    });

    const fixture = TestBed.createComponent(Conversacion);
    fixture.componentRef.setInput('usuarioActualId', 7);
    fixture.detectChanges();

    return fixture;
  }

  it('muestra el estado inicial sin mensajes', () => {
    const fixture = preparar();
    const texto = fixture.nativeElement.textContent as string;

    expect(texto).toContain('¡Que salte la conversación!');
    expect(texto).toContain('Escribe tu primer mensaje');
  });

  it('muestra los mensajes recibidos y enviados', () => {
    const fixture = preparar();

    const mensajes: MensajeVista[] = [
      {
        id: 1,
        remitenteId: 3,
        contenido: '¿Sigue disponible?',
        creadoEn: '2026-12-08T10:00:00',
      },
      {
        id: 2,
        remitenteId: 7,
        contenido: '¡Sí, está disponible!',
        creadoEn: '2026-12-08T10:01:00',
      },
    ];

    fixture.componentRef.setInput('mensajes', mensajes);
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent as string;
    const propios = fixture.nativeElement.querySelectorAll(
      '.mensajeFila.mensajePropio',
    );

    expect(texto).toContain('¿Sigue disponible?');
    expect(texto).toContain('¡Sí, está disponible!');
    expect(propios.length).toBe(1);
  });

  it('conserva el mensaje hasta que se confirma su envio', () => {
    const fixture = preparar();
    const componente = fixture.componentInstance;
    const recibir = vi.fn();

    componente.enviar.subscribe(recibir);

    const campo = fixture.nativeElement.querySelector(
      'textarea',
    ) as HTMLTextAreaElement;

    campo.value = '  Hola, me interesa el artículo  ';
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const formulario = fixture.nativeElement.querySelector(
      'form',
    ) as HTMLFormElement;

    formulario.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

    fixture.detectChanges();

    expect(recibir).toHaveBeenCalledWith(
      'Hola, me interesa el artículo',
    );

    // El texto no desaparece antes de recibir confirmacion.
    expect(campo.value).toBe('  Hola, me interesa el artículo  ');

    // Simulamos que la API ha confirmado el envio.
    componente.confirmarEnvio();
    fixture.detectChanges();

    expect(campo.value).toBe('');
  });

  it('no permite enviar mensajes vacíos', () => {
    const fixture = preparar();
    const componente = fixture.componentInstance;
    const recibir = vi.fn();

    componente.enviar.subscribe(recibir);

    const formulario = fixture.nativeElement.querySelector(
      'form',
    ) as HTMLFormElement;

    formulario.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

    expect(recibir).not.toHaveBeenCalled();
  });

  it('no permite enviar mientras hay otro mensaje en proceso', () => {
    const fixture = preparar();
    const componente = fixture.componentInstance;
    const recibir = vi.fn();

    componente.enviar.subscribe(recibir);

    const campo = fixture.nativeElement.querySelector(
      'textarea',
    ) as HTMLTextAreaElement;

    campo.value = 'Hola, ¿sigue disponible?';
    campo.dispatchEvent(new Event('input'));

    fixture.componentRef.setInput('enviando', true);
    fixture.detectChanges();

    const formulario = fixture.nativeElement.querySelector(
      'form',
    ) as HTMLFormElement;

    formulario.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );

    expect(recibir).not.toHaveBeenCalled();
  });

  it('muestra los estados de carga y error', () => {
    const fixture = preparar();

    fixture.componentRef.setInput('cargando', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Cargando mensajes...',
    );

    fixture.componentRef.setInput('cargando', false);
    fixture.componentRef.setInput(
      'error',
      'No se pudieron cargar los mensajes.',
    );

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'No se pudieron cargar los mensajes.',
    );
  });
});
