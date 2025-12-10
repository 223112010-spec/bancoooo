import { Component, OnInit, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { Router } from '@angular/router';

@Component({
  selector: 'app-inicio-ejecutivo',
  standalone: true,
  imports: [CommonModule, HttpClientModule],
  templateUrl: './inicio-ejecutivo.html',
  styleUrls: ['./inicio-ejecutivo.css']
})
export class InicioEjecutivo implements OnInit {
  
  // Usamos 'any' para evitar errores rojos en el HTML con las propiedades
  data: any = null;
  loading: boolean = true;
  apiUrl = 'http://localhost:3000/api/dashboard/ejecutivo';

  constructor(
    private http: HttpClient, 
    private router: Router,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit() {
    this.cargarDatos();
  }

  cargarDatos() {
    // 1. Validar sesión
    const userStr = localStorage.getItem('user');
    
    if (!userStr) {
      this.router.navigate(['/login']);
      return;
    }
    
    const user = JSON.parse(userStr);

    // 2. Validar Rol (Ejecutivo = 2)
    if (user.id_rol !== 2) {
      alert('Acceso denegado. No eres Ejecutivo.');
      this.router.navigate(['/login']);
      return;
    }

    // 3. Traer datos del backend
    this.http.get(`${this.apiUrl}/${user.id_usuario}`).subscribe({
      next: (res: any) => {
        this.zone.run(() => {
          console.log('Datos recibidos:', res);
          this.data = res;
          this.loading = false;
          this.cdr.detectChanges(); 
        });
      },
      error: (err) => {
        console.error('Error al conectar con backend:', err);
        this.zone.run(() => {
          this.loading = false;
        });
      }
    });
  }

  // --- MÉTODOS QUE USA EL HTML AZUL ---

  aprobar(id: number) { 
    alert(`✅ Solicitud #${id} Aprobada.`);
    // Aquí iría la lógica para actualizar la BD
  }

  rechazar(id: number) { 
    if(confirm('¿Estás seguro de rechazar esta solicitud?')) {
      alert(`❌ Solicitud #${id} Rechazada.`);
    }
  }

  // Este método es necesario porque el botón "Ver Solicitudes" del nuevo diseño lo llama
  verSolicitudes() {
    console.log("Mostrando sección de solicitudes...");
    // Podríamos hacer un scroll suave hacia abajo si la lista es muy larga
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  }

  logout() {
    localStorage.removeItem('user');
    this.router.navigate(['/login']);
  }
}