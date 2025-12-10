import { Component, Inject, OnInit, PLATFORM_ID, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Auth } from '../services/auth'; 

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ CommonModule, FormsModule, RouterModule ],
  templateUrl: './login.html',
  styleUrls: ['./login.css']
})
export class LoginComponent implements OnInit {
  email = '';
  password = '';
  rememberMe = false;
  errorMessage = '';

  constructor(
    private router: Router,
    private authService: Auth,
    @Inject(PLATFORM_ID) private platformId: Object,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('user'); // Limpiar sesión anterior
    }
  }

  login(): void {
    if (!this.email || !this.password) {
      this.errorMessage = 'Por favor, completa todos los campos.';
      this.cdr.markForCheck(); 
      return;
    }
    this.errorMessage = '';
    const credentials = { email: this.email, password: this.password };

    this.authService.login(credentials).subscribe({
      next: (response) => {
        console.log('Login Exitoso:', response);
        
        // --- ESTA ES LA LÍNEA QUE FALTABA EN TU CÓDIGO ---
        if (isPlatformBrowser(this.platformId)) {
          localStorage.setItem('user', JSON.stringify(response));
        }
        // -------------------------------------------------

        this.zone.run(() => {
          this.redirigirPorRol(response.id_rol);
        });
      },
      error: (err) => {
        console.error('Error:', err);
        if (err.status === 401) {
          this.errorMessage = 'Correo o contraseña incorrectos.';
        } else {
          this.errorMessage = 'Error de conexión.';
        }
        this.cdr.markForCheck();
      }
    });
  }

  private redirigirPorRol(roleId: number): void {
    let route = '';
    switch (roleId) {
      case 1: route = '/inicio-gerente'; break;
      case 2: route = '/inicio-ejecutivo'; break;
      case 3: route = '/inicio-cliente'; break;
      default: return;
    }
    this.router.navigate([route]);
  }
}