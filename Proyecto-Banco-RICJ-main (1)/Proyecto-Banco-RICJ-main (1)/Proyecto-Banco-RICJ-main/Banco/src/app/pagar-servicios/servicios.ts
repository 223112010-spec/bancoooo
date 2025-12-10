// src/app/pages/servicios/servicios.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../services/api';
import { Auth } from '../services/auth';
import { HttpClient } from '@angular/common/http';

const IS_BROWSER =
  typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

interface Service {
  id: number;
  name: string;
  icon: string;
  category: string;
}

interface SavedService {
  id: number;
  serviceName: string;
  accountNumber: string;
  nickname: string;
}

interface Cuenta {
  id_cuenta: number;
  descripcion_tipo: string;
  numero_cuenta: string;
  saldo: number;
}

@Component({
  selector: 'app-servicios',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './servicios.html',
  styleUrls: ['./servicios.css']
})

export class ServiciosComponent implements OnInit {
  // ---- TUS PROPIEDADES EXISTENTES ----
  services: Service[] = [];
  savedServices: SavedService[] = [];
  selectedService: Service | null = null;
  selectedSavedService: SavedService | null = null;

  serviceAccountNumber = '';
  paymentAmount = 0;
  reference = '';

  sourceAccount = '';
  cuentasOrigen: Cuenta[] = [];
  cuentaSeleccionada: Cuenta | null = null;

  paymentFee = 5;
  amountError = '';
  useSavedService = false;

  private savedServicesMemory: SavedService[] = [];

  constructor(
    private router: Router,
    private apiService: Api,
    private authService: Auth,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.loadServices();
    this.loadSavedServices();
    this.cargarCuentasUsuario();
  }

  cargarCuentasUsuario(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) { this.authService.logout(); return; }

    this.apiService.getDatosCliente(idUsuario).subscribe({
      next: (data: any) => {
        this.cuentasOrigen = (data.cuentas || [])
          .filter((c: Cuenta) => c.descripcion_tipo === 'Cuenta de Ahorro');

        if (this.cuentasOrigen.length > 0) {
          this.cuentaSeleccionada = this.cuentasOrigen[0];
          this.sourceAccount = String(this.cuentaSeleccionada.id_cuenta);
        } else {
          alert('No tienes cuentas disponibles para pagar servicios');
          this.goBack();
        }
      },
      error: () => {
        alert('Error al cargar tus cuentas');
        this.goBack();
      }
    });
  }

  onSourceAccountChange(): void {
    const id = parseInt(this.sourceAccount, 10);
    this.cuentaSeleccionada = this.cuentasOrigen.find(c => c.id_cuenta === id) || null;
    this.validateAmount();
  }

  loadServices(): void {
    this.services = [
      { id: 1,  name: 'CFE (Luz)',          icon: '⚡', category: 'utilities' },
      { id: 2,  name: 'Telmex (Internet)',  icon: '🌐', category: 'internet'  },
      { id: 3,  name: 'Izzi (Cable/Internet)', icon: '📺', category: 'internet' },
      { id: 4,  name: 'SAPAC (Agua)',       icon: '💧', category: 'utilities' },
      { id: 5,  name: 'Megacable',          icon: '📡', category: 'internet'  },
      { id: 6,  name: 'Totalplay',          icon: '🎬', category: 'internet'  },
      { id: 7,  name: 'Sky',                icon: '📡', category: 'tv'        },
      { id: 8,  name: 'Gas Natural',        icon: '🔥', category: 'utilities' },
      { id: 9,  name: 'Telcel',             icon: '📱', category: 'phone'     },
      { id: 10, name: 'Movistar',           icon: '📱', category: 'phone'     },
      { id: 11, name: 'AT&T',               icon: '📱', category: 'phone'     },
      { id: 12, name: 'Unefon',             icon: '📱', category: 'phone'     }
    ];
  }

loadSavedServices(): void {
  if (IS_BROWSER) {
    try {
      const saved = window.localStorage.getItem('savedServices');
      if (saved) {
        this.savedServices = JSON.parse(saved);
        return;
      }
    } catch {
      // Ignorar y usar fallback
    }
  }
  // Fallback (sin localStorage o vacío)
  this.savedServices = this.savedServicesMemory.length
    ? this.savedServicesMemory
    : [
        { id: 1, serviceName: 'CFE (Luz)',         accountNumber: '123456789012', nickname: 'Casa Principal' },
        { id: 2, serviceName: 'Telmex (Internet)', accountNumber: '555-123-4567', nickname: 'Internet Casa' }
      ];
}

  onServiceChange(): void {
    this.paymentAmount = 0;
    this.serviceAccountNumber = '';
    this.reference = '';
    this.amountError = '';
  }

  onSavedServiceChange(): void {
    if (this.selectedSavedService) {
      this.serviceAccountNumber = this.selectedSavedService.accountNumber;
      const found = this.services.find(s => s.name === this.selectedSavedService!.serviceName);
      this.selectedService = found || null;
    }
    this.paymentAmount = 0;
    this.reference = '';
    this.amountError = '';
  }

  toggleSavedService(): void {
    this.useSavedService = !this.useSavedService;
    this.selectedService = null;
    this.selectedSavedService = null;
    this.serviceAccountNumber = '';
    this.paymentAmount = 0;
    this.reference = '';
    this.amountError = '';
  }

  validateAmount(): void {
    this.amountError = '';
    const available = this.cuentaSeleccionada?.saldo || 0;
    const total = (this.paymentAmount || 0) + this.paymentFee;

    if (this.paymentAmount <= 0) {
      this.amountError = 'El monto debe ser mayor a $0';
    } else if (this.paymentAmount > 50000) {
      this.amountError = 'El monto máximo por servicio es $50,000';
    } else if (total > available) {
      this.amountError = `Saldo insuficiente. Disponible: $${available.toFixed(2)} (incluye comisión de $${this.paymentFee.toFixed(2)})`;
    }
  }

  get availableBalance(): number {
    return this.cuentaSeleccionada?.saldo || 0;
  }

  canPay(): boolean {
    const hasService = this.useSavedService ? !!this.selectedSavedService : !!this.selectedService;
    const total = this.paymentAmount + this.paymentFee;
    return (
      hasService &&
      this.serviceAccountNumber.trim().length > 0 &&
      this.paymentAmount > 0 &&
      this.paymentAmount <= 50000 &&
      total <= this.availableBalance &&
      this.amountError === '' &&
      this.cuentaSeleccionada !== null
    );
  }

  private genRef(): string {
    const ts = Date.now().toString().slice(-8);
    const rnd = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `SER-${ts}-${rnd}`;
  }

  confirmPayment(): void {
    if (!this.canPay() || !this.cuentaSeleccionada) return;

    const serviceName = this.useSavedService
      ? (this.selectedSavedService?.serviceName || '')
      : (this.selectedService?.name || '');

    const total = this.paymentAmount + this.paymentFee;
    const ok = confirm(
      `¿Confirmar pago de servicio?\n\n` +
      `Servicio: ${serviceName}\n` +
      `Cuenta/Referencia: ${this.serviceAccountNumber}\n` +
      `Monto: $${this.paymentAmount.toFixed(2)}\n` +
      `Comisión: $${this.paymentFee.toFixed(2)}\n` +
      `Total a pagar: $${total.toFixed(2)}\n` +
      (this.reference ? `Concepto: ${this.reference}` : '')
    );
    if (!ok) return;

    const ref = this.genRef();

    // 1) Ejecutar pago de servicio (el servidor calcula la comisión real)
    const body = {
      idCuentaOrigen: this.cuentaSeleccionada.id_cuenta,
      servicio: serviceName,
      numeroReferencia: this.serviceAccountNumber,
      monto: this.paymentAmount,
      concepto: this.reference ? `${this.reference} - Ref: ${ref}` : `Ref: ${ref}`
    };

    const urlPago = 'http://localhost:3000/api/servicio';
    this.http.post<any>(urlPago, body).subscribe({
      next: (resp) => {
        if (resp?.status === 'success') {
          // 2) Generar PDF
          const payloadPDF = {
            tipo: 'servicio',
            folio: resp.idMovimiento,
            fecha: resp.fecha,
            origen: {
              nombre: 'Cuenta propia',
              banco: 'InnovaBank',
              numero_cuenta: this.cuentaSeleccionada!.numero_cuenta,
              alias: this.cuentaSeleccionada!.descripcion_tipo
            },
            destino: {
              nombre: serviceName,
              referencia: this.serviceAccountNumber
            },
            monto: this.paymentAmount,
            comision: resp.comision ?? this.paymentFee,
            total: resp.totalDebitado ?? total, // monto + comisión
            concepto: body.concepto
          };

          this.http.post('http://localhost:3000/api/comprobante', payloadPDF, { responseType: 'blob' })
            .subscribe({
              next: (blob) => {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `comprobante_servicio_${resp.idMovimiento}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);

                alert(
                  `✅ Pago realizado\n\n` +
                  `Servicio: ${serviceName}\n` +
                  `Monto: $${this.paymentAmount.toFixed(2)}\n` +
                  `Comisión: $${(resp.comision ?? this.paymentFee).toFixed(2)}\n` +
                  `Total: $${(resp.totalDebitado ?? total).toFixed(2)}\n` +
                  `Nuevo saldo: $${(resp.saldoNuevo ?? 0).toFixed(2)}`
                );
                this.goBack();
              },
              error: () => {
                alert('Pago OK, pero no se pudo generar el PDF');
                this.goBack();
              }
            });
        } else {
          alert('No se pudo completar el pago');
        }
      },
      error: (err) => {
        alert(`Error: ${err?.error?.message || 'No se pudo completar el pago'}`);
      }
    });
  }

saveService(): void {
  if (!this.selectedService || !this.serviceAccountNumber) {
    alert('Selecciona un servicio y proporciona el número de cuenta');
    return;
  }
  const nickname = prompt('Ingresa un nombre para identificar este servicio:');
  if (!nickname) return;

  const newSaved: SavedService = {
    id: (this.savedServices.at(-1)?.id || 0) + 1,
    serviceName: this.selectedService.name,
    accountNumber: this.serviceAccountNumber,
    nickname
  };

  this.savedServices.push(newSaved);

  if (IS_BROWSER) {
    try {
      window.localStorage.setItem('savedServices', JSON.stringify(this.savedServices));
    } catch {
      this.savedServicesMemory = [...this.savedServices];
    }
  } else {
    this.savedServicesMemory = [...this.savedServices];
  }

  alert('✅ Servicio guardado exitosamente. Ahora podrás encontrarlo en "Servicios Guardados"');
}

  goBack(): void { this.router.navigate(['/inicio-cliente']); }
  logout(): void {
    const ok = confirm('¿Deseas volver al inicio?');
    if (ok) this.router.navigate(['/inicio-cliente']);
  }
}