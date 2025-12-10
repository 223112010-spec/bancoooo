import { Component, OnInit, Inject, PLATFORM_ID, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { Api } from '../services/api'; 
import { Auth } from '../services/auth'; 

// --- Interfaces ---
interface Gerente {
  nombre: string;
  apellido_paterno: string;
  rol: string;
}
interface MiembroEquipo {
  id: number;
  iniciales: string;
  nombre: string;
  rol: string;
  performance: 'Excelente' | 'Bueno' | 'Regular';
}
interface DecisionPendiente {
  id: number;
  titulo: string;
  detalle: string;
  fecha: string;
}
interface EstadisticasGerente {
  carteraTotal: string;
  clientesActivos: number;
  ejecutivosACargo: number;
}

@Component({
  selector: 'app-inicio-gerente',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './inicio-gerente.html',
  styleUrls: ['./inicio-gerente.css']
})
export class InicioGerente implements OnInit {

  public gerente: Gerente | null = null;
  public equipo: MiembroEquipo[] = [];
  public decisionesPendientes: DecisionPendiente[] = [];
  public estadisticas: EstadisticasGerente | null = null;

  constructor(
    private apiService: Api,
    private authService: Auth,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object,
    private cdr: ChangeDetectorRef,
    private zone: NgZone // Inyectado para Zoneless
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.cargarDatosGerente();
    }
  }

  cargarDatosGerente(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) {
      this.authService.logout();
      return;
    }

    this.apiService.getDatosGerente(idUsuario).subscribe({
      next: (data: any) => {
        // Ejecutamos la asignación dentro de la zona de Angular
        this.zone.run(() => {
          this.gerente = data.gerente;
          this.estadisticas = data.estadisticas;
          this.equipo = data.equipo;
          this.decisionesPendientes = data.decisionesPendientes;
          this.cdr.markForCheck(); // Forzamos el refresco
        });
      },
      error: (err: any) => {
        console.error('¡ERROR! Falló la llamada a getDatosGerente:', err);
        this.authService.logout();
      }
    });
  }

  // --- (Métodos de acciones) ---
  logout(): void {
    this.authService.logout();
    alert('Cerrando sesión...');
  }
  
  manageTeam(): void { alert('Función de gestión de equipo'); }
  handleComplaints(): void { alert('Función de manejo de quejas'); }
  approveCredits(): void { alert('Función de aprobación de créditos'); }
  reviewReports(): void { alert('Función de revisión de reportes'); }
  approveItem(item: DecisionPendiente): void { alert(`Aprobando: ${item.titulo}`); }
  rejectItem(item: DecisionPendiente): void { alert(`Rechazando: ${item.titulo}`); }
  viewEmployeeDetails(member: MiembroEquipo): void { alert(`Viendo detalles de ${member.nombre}`); }
  assignTask(member: MiembroEquipo, event: Event): void {
    event.stopPropagation();
    alert(`Asignando tarea a ${member.nombre}`);
  }
}