import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common'; // --- CAMBIO: Importamos isPlatformBrowser ---
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Router } from '@angular/router';

@Injectable({
  providedIn: 'root'
})
export class Auth {
  private apiUrl = 'http://localhost:3000';

  // --- CAMBIO: Inyectamos PLATFORM_ID para saber dónde se ejecuta el código ---
  constructor(
    private http: HttpClient,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  login(credentials: { email: string, password: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/login`, credentials).pipe(
      tap(response => {
        // --- CAMBIO: Solo usamos localStorage si estamos en el navegador ---
        if (isPlatformBrowser(this.platformId)) {
          if (response && response.status === 'success') {
            localStorage.setItem('currentUser', JSON.stringify({
              id_usuario: response.id_usuario,
              id_rol: response.id_rol
            }));
          }
        }
      })
    );
  }

  getIdUsuario(): number | null {
    // --- CAMBIO: Solo leemos de localStorage si estamos en el navegador ---
    if (isPlatformBrowser(this.platformId)) {
      const user = localStorage.getItem('currentUser');
      if (user) {
        return JSON.parse(user).id_usuario;
      }
    }
    // Si estamos en el servidor, siempre devolvemos null.
    return null;
  }

  logout(): void {
    // --- CAMBIO: Solo borramos de localStorage si estamos en el navegador ---
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('currentUser');
    }
    this.router.navigate(['/login']);
  }
}