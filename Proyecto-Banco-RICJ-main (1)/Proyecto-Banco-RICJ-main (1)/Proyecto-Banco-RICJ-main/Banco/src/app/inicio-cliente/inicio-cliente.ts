import { Component, OnInit, Inject, PLATFORM_ID, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
// ¡NUEVO! Importa HttpClient y HttpErrorResponse
import { HttpClient, HttpErrorResponse } from '@angular/common/http'; 

import { Api } from '../services/api';
import { Auth } from '../services/auth';

// --- Definición de Interfaces (Completas) ---
interface Tarjeta {
  tipo: string;
  numero_tarjeta: string;
  fecha_vencimiento: string;
  limite_credito?: number;
}
interface Cuenta {
  id_cuenta: number;
  descripcion_tipo: string;
  numero_cuenta: string;
  saldo: number;
  tarjeta?: Tarjeta;
}
interface Movimiento {
  tipo: string;
  monto: number;
  fecha_movimiento: string;
  descripcion: string;
}
interface Cliente {
  nombre: string;
  apellido_paterno: string;
  rol: string;
}

// ¡NUEVO! Interface para la oferta
interface OfertaCredito {
  id_oferta: number;
  id_cliente: number;
  monto: number;
  tasa_interes: number;
  plazo_meses: number;
  estado: string;
}

@Component({
  selector: 'app-inicio-cliente',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './inicio-cliente.html',
  styleUrls: ['./inicio-cliente.css']
})
export class InicioCliente implements OnInit {

  public cliente: Cliente | null = null;
  public cuentas: Cuenta[] = [];
  public movimientos: Movimiento[] = [];
  public saldoTotal: number = 0;
  public ingresosMes: number = 0;
  public gastosMes: number = 0;
  public ahorroMes: number = 0;

  // ¡NUEVO! Propiedad para guardar la oferta
  public oferta: OfertaCredito | null = null;

  constructor(
    private apiService: Api,
    private authService: Auth,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object,
    private cdr: ChangeDetectorRef,
    // Inyectamos NgZone para el modo Zoneless
    private zone: NgZone,
    private http: HttpClient // ¡NUEVO! Inyecta HttpClient
  ) {}

  ngOnInit(): void {
    // Evita errores de SSR
    if (isPlatformBrowser(this.platformId)) {
      this.cargarDatosCliente();
    }
  }

  cargarDatosCliente(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) {
      this.authService.logout();
      return;
    }

    this.apiService.getDatosCliente(idUsuario).subscribe({
      next: (data: any) => {
        // --- ESTA ES LA CORRECCIÓN CLAVE ---
        // Ejecutamos la asignación de datos DENTRO de la zona de Angular
        this.zone.run(() => {
          this.cliente = data.cliente;
          this.cuentas = data.cuentas;
          this.movimientos = data.movimientos;
          
          // ¡NUEVO! Asignamos la oferta si existe
          this.oferta = data.oferta;
          
          this.calcularSaldoTotal();
          this.calcularResumenFinanciero(); 
          
          this.cdr.markForCheck(); // Forzamos el refresco
        });
      },
      error: (err: any) => {
        console.error('¡ERROR! Falló la llamada a getDatosCliente:', err);
        this.authService.logout();
      }
    });
  }

  private calcularSaldoTotal(): void {
    if (this.cuentas && this.cuentas.length > 0) {
      this.saldoTotal = this.cuentas.reduce((total, cuenta) => total + cuenta.saldo, 0);
    } else {
      this.saldoTotal = 0;
    }
  }

  private calcularResumenFinanciero(): void {
    this.ingresosMes = 0;
    this.gastosMes = 0;
    
    for (const mov of this.movimientos) {
      if (mov.monto > 0) {
        this.ingresosMes += mov.monto;
      } else {
        this.gastosMes += Math.abs(mov.monto); 
      }
    }
    
    this.ahorroMes = this.ingresosMes - this.gastosMes;
  }
  
  logout(): void {
    this.authService.logout();
    alert('Cerrando sesión...');
  }
  
  // --- (Métodos de acciones no cambian) ---
transfer(): void { 
  this.router.navigate(['/transferencia']);
}  

payBills(): void { 
  this.router.navigate(['/pagar-tarjeta']);
}  

deposit(): void { 
  this.router.navigate(['/depositar']);
}  

withdraw(): void { 
  this.router.navigate(['/retirar']);
}

payServices(): void { 
  this.router.navigate(['/servicios']);
}
  
requestLoan(): void { 
  this.router.navigate(['/prestamo']);
}
  
openAccount(): void { 
this.router.navigate(['/crear-cuenta']);}
  
requestCard(): void { 
  this.router.navigate(['/solicitud-tarjeta']);
}

investments(): void { 
  this.router.navigate(['/inversiones']);
}

viewDetails(accountType: string): void { alert(`Ver detalles de ${accountType}`); }
  
onFilterChange(event: Event): void { /* Lógica de filtrado */ }
  
filterTransactions(filterType: string): void { /* Lógica de filtrado */ }

  // --- ¡NUEVOS MÉTODOS PARA LA OFERTA! ---

  /**
   * El cliente acepta la oferta y es enviado al formulario de préstamo.
   * Le pasamos los datos de la oferta a través de los Query Params.
   */
aceptarOferta(): void {
    if (!this.oferta) return;
    
    alert('¡Excelente! Serás redirigido al formulario para confirmar tu tarjeta.');
    
    // Navegamos al formulario de préstamo
    // ¡CORRECCIÓN! Ya no pasamos el id_cliente. El formulario lo obtendrá del Auth.
    this.router.navigate(['/solicitud-tarjeta'], { 
      queryParams: {
        id_oferta: this.oferta.id_oferta,
        monto: this.oferta.monto,
        tasa: this.oferta.tasa_interes,
        plazo: this.oferta.plazo_meses
      } 
    });
  }

  /**
   * El cliente rechaza la oferta.
   * Llamamos al backend para "esconder" esta oferta.
   */
  rechazarOferta(): void {
    if (!this.oferta) return;

    if (confirm('¿Estás seguro de que quieres rechazar esta oferta? No volverá a aparecer.')) {
      this.http.post('http://localhost:3000/api/oferta/rechazar', { id_oferta: this.oferta.id_oferta })
        .subscribe({
          next: () => {
            this.zone.run(() => {
              this.oferta = null; // Ocultamos la oferta de la UI
              this.cdr.markForCheck();
            });
          },
          error: (err: HttpErrorResponse) => {
            console.error('Error al rechazar oferta:', err);
            alert(`Error: ${err.error?.message || 'No se pudo rechazar la oferta'}`);
          }
        });
    }
  }
}