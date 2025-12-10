import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../services/api';
import { Auth } from '../services/auth';
import { HttpClient } from '@angular/common/http';

interface WithdrawAccount {
  id_cuenta: number;
  descripcion_tipo: string;
  numero_cuenta: string;
  saldo: number;
  dailyLimit: number;
}

@Component({
  selector: 'app-retirar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './retirar.html',
  styleUrls: ['./retirar.css']
})
export class RetirarComponent implements OnInit {

  withdrawAccounts: WithdrawAccount[] = [];
  selectedAccount: WithdrawAccount | null = null;
  withdrawAmount: number = 0;
  withdrawMethod: string = 'atm'; // 'atm' o 'branch'
  atmLocation: string = '';
  withdrawFee: number = 0;
  amountError: string = '';
  todayWithdrawn: number = 0; // Por ahora en 0, se puede calcular desde BD

  constructor(
    private router: Router,
    private apiService: Api,
    private authService: Auth,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.loadWithdrawAccounts();
    this.calculateFee();
  }

  loadWithdrawAccounts(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) {
      this.authService.logout();
      return;
    }

    this.apiService.getDatosCliente(idUsuario).subscribe({
      next: (data: any) => {
        // Filtrar solo cuentas de ahorro (no tarjetas de crédito)
        this.withdrawAccounts = data.cuentas
          .filter((c: any) => c.descripcion_tipo === 'Cuenta de Ahorro')
          .map((c: any) => ({
            id_cuenta: c.id_cuenta,
            descripcion_tipo: c.descripcion_tipo,
            numero_cuenta: c.numero_cuenta,
            saldo: c.saldo,
            dailyLimit: 10000 // Límite estándar de $10,000 diarios
          }));

        // Verificar si tiene cuentas
        if (this.withdrawAccounts.length === 0) {
          alert('No tienes cuentas disponibles para retiros');
          this.goBack();
        }
      },
      error: (err: any) => {
        console.error('Error al cargar cuentas:', err);
        alert('Error al cargar tus cuentas');
        this.goBack();
      }
    });
  }

  onAccountChange(): void {
    this.withdrawAmount = 0;
    this.withdrawFee = 0;
    this.amountError = '';
    this.atmLocation = '';
  }

  validateAmount(): void {
    this.amountError = '';
    if (!this.selectedAccount) { this.amountError = 'Debes seleccionar una cuenta'; return; }

    // asegúrate de tener la comisión actualizada antes de validar
    this.calculateFee();

    const totalToWithdraw = this.withdrawAmount + this.withdrawFee;

    if (this.withdrawAmount <= 0) {
      this.amountError = 'El monto debe ser mayor a $0';
    } else if (totalToWithdraw > this.selectedAccount.saldo) {
      this.amountError = `Saldo insuficiente. Disponible: $${this.selectedAccount.saldo.toFixed(2)} (incluye comisión de $${this.withdrawFee.toFixed(2)})`;
    } else if (this.withdrawAmount + this.todayWithdrawn > this.selectedAccount.dailyLimit) {
      const disponibleHoy = this.selectedAccount.dailyLimit - this.todayWithdrawn;
      this.amountError = `Límite diario excedido. Disponible hoy: $${disponibleHoy.toFixed(2)}`;
    } else if (this.withdrawMethod === 'atm') {
      if (this.withdrawAmount < 100) this.amountError = 'El monto mínimo en cajeros es $100';
      else if (this.withdrawAmount % 100 !== 0) this.amountError = 'El monto debe ser múltiplo de $100 para cajeros automáticos';
    }
  }

  calculateFee(): void {
    this.withdrawFee = (this.withdrawMethod === 'atm') ? 10 : 0;
  }

  get availableToWithdraw(): number {
    if (!this.selectedAccount) return 0;
    return Math.min(
      this.selectedAccount.saldo - this.withdrawFee,
      this.selectedAccount.dailyLimit - this.todayWithdrawn
    );
  }

  canWithdraw(): boolean {
    if (!this.selectedAccount) return false;
    const totalToWithdraw = this.withdrawAmount + this.withdrawFee;
    return (
      this.withdrawAmount > 0 &&
      totalToWithdraw <= this.selectedAccount.saldo &&
      this.withdrawAmount + this.todayWithdrawn <= this.selectedAccount.dailyLimit &&
      this.amountError === '' &&
      (this.withdrawMethod === 'branch' || (this.withdrawAmount % 100 === 0 && this.withdrawAmount >= 100))
    );
  }

  private refRetiro(): string {
    const ts = Date.now().toString().slice(-8);
    const rnd = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `RET-${ts}-${rnd}`;
  }

  confirmWithdraw(): void {
    this.validateAmount();
    if (!this.canWithdraw() || !this.selectedAccount) return;

    const methodText = this.withdrawMethod === 'atm' ? 'cajero automático' : 'sucursal bancaria';
    const totalDebitado = this.withdrawAmount + this.withdrawFee;
    const locationText = this.atmLocation && this.withdrawMethod === 'atm'
      ? `\nUbicación: ${this.getLocationName(this.atmLocation)}`
      : '';

    const ok = confirm(
      `¿Confirmar retiro de $${this.withdrawAmount.toFixed(2)} MXN en ${methodText}?${locationText}\n\n` +
      `Comisión: $${this.withdrawFee.toFixed(2)}\n` +
      `Total a debitar: $${totalDebitado.toFixed(2)}\n` +
      `Nuevo saldo: $${(this.selectedAccount.saldo - totalDebitado).toFixed(2)}`
    );
    if (!ok) return;

    const ref = this.refRetiro();
    const body = {
      idCuentaOrigen: this.selectedAccount.id_cuenta,
      metodo: this.withdrawMethod,          // 'atm' | 'branch'
      monto: this.withdrawAmount,
      ubicacion: this.getLocationName(this.atmLocation) || '',
      descripcion: `Referencia ${ref}`
    };

    this.http.post<any>('http://localhost:3000/api/retiro', body).subscribe({
      next: (resp) => {
        if (resp?.status === 'success') {
          // Genera y descarga PDF con tu /api/comprobante
          const payloadPDF = {
            tipo: 'retiro',
            folio: resp.idMovimiento,
            fecha: resp.fecha,
            origen: {
              nombre: 'Cuenta propia',
              banco: 'InnovaBank',
              numero_cuenta: this.selectedAccount!.numero_cuenta,
              alias: this.selectedAccount!.descripcion_tipo
            },
            destino: { nombre: (this.withdrawMethod === 'atm' ? 'Cajero Automático' : 'Sucursal Bancaria') },
            monto: this.withdrawAmount,
            comision: resp.comision ?? this.withdrawFee,
            total: resp.totalDebitado ?? totalDebitado,     // total cargado
            concepto: `Retiro (${methodText}) - Ref: ${ref}`
          };

          this.http.post('http://localhost:3000/api/comprobante', payloadPDF, { responseType: 'blob' })
            .subscribe({
              next: (blob) => {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `comprobante_retiro_${resp.idMovimiento}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);

                alert(
                  `✅ Retiro realizado\n\n` +
                  `Monto: $${this.withdrawAmount.toFixed(2)}\n` +
                  `Comisión: $${(resp.comision ?? this.withdrawFee).toFixed(2)}\n` +
                  `Total debitado: $${(resp.totalDebitado ?? totalDebitado).toFixed(2)}\n` +
                  `Nuevo saldo: $${(resp.saldoNuevo ?? 0).toFixed(2)}`
                );
                this.goBack();
              },
              error: () => {
                alert('Retiro OK, pero no se pudo generar el PDF');
                this.goBack();
              }
            });
        } else {
          alert('No se pudo completar el retiro');
        }
      },
      error: (err) => {
        alert(`Error: ${err?.error?.message || 'No se pudo completar el retiro'}`);
      }
    });
  }
  
  getLocationName(code: string): string {
    const locations: { [key: string]: string } = {
      'centro': 'Centro Comercial - Naucalpan Centro',
      'plaza': 'Plaza Satélite',
      'universidad': 'Ciudad Universitaria',
      'aeropuerto': 'Aeropuerto Internacional'
    };
    return locations[code] || '';
  }

  goBack(): void {
    this.router.navigate(['/inicio-cliente']);
  }

  logout(): void {
    const confirmed = confirm('¿Deseas volver al inicio?');
    if (confirmed) {
      this.router.navigate(['/inicio-cliente']);
    }
  }
}