import { DatePipe } from '@angular/common';
import { Component, input, output, signal } from '@angular/core';

export interface MensajeVista {
  id: number;
  remitenteId: number;
  contenido: string;
  creadoEn: string;
}

@Component({
  selector: 'app-conversacion',
  imports: [DatePipe],
  templateUrl: './conversacion.html',
  styleUrl: './conversacion.css',
})
export class Conversacion {
  readonly mensajes = input<MensajeVista[]>([]);
  readonly usuarioActualId = input.required<number>();
  readonly titulo = input('Conversación');
  readonly cargando = input(false);
  readonly enviando = input(false);
  readonly error = input<string | null>(null);

  readonly enviar = output<string>();

  protected readonly borrador = signal('');

  protected actualizarBorrador(event: Event): void {
    const campo = event.target as HTMLTextAreaElement;
    this.borrador.set(campo.value);
  }

  protected enviarMensaje(event: Event): void {
    event.preventDefault();

    const contenido = this.borrador().trim();

    if (!contenido || this.enviando() || this.cargando()) {
      return;
    }

    // Comunicamos el mensaje, pero conservamos el texto.
    // El componente que conecta con la API confirmará el envío.
    this.enviar.emit(contenido);
  }

  // Se llama únicamente cuando el servidor confirma el envío.
  confirmarEnvio(): void {
    this.borrador.set('');
  }
}
