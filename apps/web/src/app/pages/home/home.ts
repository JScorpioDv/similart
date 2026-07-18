import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RoomApiService } from '../../core/room-api.service';
import { SessionService } from '../../core/session.service';

@Component({
  selector: 'app-home',
  imports: [FormsModule],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly roomApi = inject(RoomApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  username = '';
  joinCode = '';
  creating = signal(false);
  errorMessage = signal('');

  createRoom(): void {
    const username = this.username.trim();
    if (!username) {
      this.errorMessage.set('Escribe tu nombre antes de crear una sala.');
      return;
    }

    this.errorMessage.set('');
    this.creating.set(true);
    this.roomApi.createRoom().subscribe({
      next: ({ code }) => {
        this.session.username.set(username);
        this.router.navigate(['/room', code]);
      },
      error: () => {
        this.creating.set(false);
        this.errorMessage.set('No se pudo crear la sala. Inténtalo de nuevo.');
      },
    });
  }

  joinRoom(): void {
    const username = this.username.trim();
    const code = this.joinCode.trim().toUpperCase();
    if (!username || !code) {
      this.errorMessage.set('Completa tu nombre y el código de la sala.');
      return;
    }

    this.errorMessage.set('');
    this.session.username.set(username);
    this.router.navigate(['/room', code]);
  }
}
