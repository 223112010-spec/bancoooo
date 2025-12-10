import { Component, ChangeDetectorRef, NgZone } from '@angular/core'; // <--- IMPORTANTE
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { Router, RouterModule } from '@angular/router';

@Component({
  selector: 'app-olvide-contrasena',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule, RouterModule],
  templateUrl: './olvide-contraseña.html',
  styleUrls: ['./olvide-contraseña.css']
})
export class OlvideContrasenaComponent {
  email: string = '';
  code: string = '';
  newPassword: string = '';
  confirmPassword: string = '';
  
  step: number = 1; // 1: Email, 2: Código, 3: Nueva Password
  
  errorMessage: string = '';
  successMessage: string = '';
  isLoading: boolean = false;

  private apiUrl = 'http://localhost:3000/api';

  constructor(
    private http: HttpClient, 
    private router: Router,
    private cdr: ChangeDetectorRef, // <--- Para actualizar la vista
    private zone: NgZone            // <--- Para asegurar la navegación
  ) {}

  // PASO 1: Solicitar código
  requestReset() {
    if (!this.email) { this.errorMessage = 'Ingresa tu correo.'; return; }
    
    this.isLoading = true;
    this.errorMessage = '';

    this.http.post<any>(`${this.apiUrl}/forgot-password`, { email: this.email }).subscribe({
      next: (res) => {
        // Forzamos la actualización de la pantalla al Paso 2
        this.zone.run(() => {
          this.isLoading = false;
          this.step = 2; // <--- AQUÍ CAMBIA LA PANTALLA
          this.successMessage = 'Código enviado. Revisa tu correo.';
          this.cdr.detectChanges(); // <--- Aplica el cambio visual
        });
      },
      error: (err) => {
        this.zone.run(() => {
          this.isLoading = false;
          this.errorMessage = err.error.message || 'Error al enviar código.';
          this.cdr.detectChanges();
        });
      }
    });
  }

  // PASO 2: Verificar código
  verifyCode() {
    if (!this.code) { this.errorMessage = 'Ingresa el código.'; return; }
    
    this.isLoading = true;
    this.errorMessage = '';

    this.http.post<any>(`${this.apiUrl}/verify-code`, { email: this.email, code: this.code }).subscribe({
      next: (res) => {
        this.zone.run(() => {
          this.isLoading = false;
          this.step = 3; // <--- AQUÍ CAMBIA A LA PANTALLA DE NUEVA CONTRASEÑA
          this.successMessage = 'Código correcto.';
          this.cdr.detectChanges();
        });
      },
      error: (err) => {
        this.zone.run(() => {
          this.isLoading = false;
          this.errorMessage = 'Código incorrecto.';
          this.cdr.detectChanges();
        });
      }
    });
  }

  // PASO 3: Guardar nueva contraseña
  resetPassword() {
    if (this.newPassword !== this.confirmPassword) {
      this.errorMessage = 'Las contraseñas no coinciden.';
      return;
    }
    if (this.newPassword.length < 5) {
      this.errorMessage = 'La contraseña es muy corta (mínimo 5).';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.http.post<any>(`${this.apiUrl}/reset-password`, { 
      email: this.email, 
      code: this.code, 
      newPassword: this.newPassword 
    }).subscribe({
      next: (res) => {
        this.zone.run(() => {
          this.isLoading = false;
          alert('¡Contraseña actualizada! Ahora puedes iniciar sesión.');
          this.router.navigate(['/login']);
        });
      },
      error: (err) => {
        this.zone.run(() => {
          this.isLoading = false;
          this.errorMessage = 'Error al actualizar la contraseña.';
          this.cdr.detectChanges();
        });
      }
    });
  }
}