import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../services/api';
import { Auth } from '../services/auth';
import { HttpClient } from '@angular/common/http';

interface DepositAccount {
  id_cuenta: number;
  descripcion_tipo: string;
  numero_cuenta: string;
  numero_cuenta_completo: string;
  saldo: number;
}

@Component({
  selector: 'app-depositar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './depositar.html',
  styleUrls: ['./depositar.css']
})
export class DepositarComponent implements OnInit {

  depositAccounts: DepositAccount[] = [];
  selectedAccount: DepositAccount | null = null;
  depositAmount: number = 0;
  depositMethod: string = 'bank'; // 'bank', 'cash', 'check'
  referenceNumber: string = '';
  description: string = '';
  amountError: string = '';
  depositFee: number = 0;

  constructor(
    private router: Router,
    private apiService: Api,
    private authService: Auth,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.loadDepositAccounts();
  }

  loadDepositAccounts(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) {
      this.authService.logout();
      return;
    }

    this.apiService.getDatosCliente(idUsuario).subscribe({
      next: (data: any) => {
        // Filtrar solo cuentas de ahorro (no tarjetas de crédito)
        this.depositAccounts = data.cuentas
          .filter((c: any) => c.descripcion_tipo === 'Cuenta de Ahorro')
          .map((c: any) => ({
            id_cuenta: c.id_cuenta,
            descripcion_tipo: c.descripcion_tipo,
            numero_cuenta: c.numero_cuenta, // Ya viene enmascarado
            numero_cuenta_completo: c.numero_cuenta,
            saldo: c.saldo
          }));

        // Verificar si tiene cuentas
        if (this.depositAccounts.length === 0) {
          alert('No tienes cuentas de ahorro disponibles para depósitos');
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
    this.depositAmount = 0;
    this.depositFee = 0;
    this.amountError = '';
    this.referenceNumber = '';
  }

  validateAmount(): void {
    this.amountError = '';

    if (this.depositAmount <= 0) {
      this.amountError = 'El monto debe ser mayor a $0';
      this.depositFee = 0;
      return;
    }
    if (this.depositAmount > 999999.99) {
      this.amountError = 'El monto máximo de depósito es $999,999.99';
    }

    // Calcular comisión según método
    this.calculateFee();

    // Reglas mínimas por método
    const minByMethod =
      this.depositMethod === 'cash' ? 10 : // efectivo: mínimo $10
      this.depositMethod === 'check' ? 25 : // cheque: comisión fija $25; el monto debe superar eso
      0;

    if (this.depositMethod === 'cash' && this.depositAmount < 10) {
      this.amountError = 'Para depósito en efectivo el mínimo es $10.00';
    }

    // El neto jamás debe ser <= 0
    const net = this.depositAmount - this.depositFee;
    if (net <= 0) {
      const needed = (this.depositFee + 0.01); // un centavo por arriba de la comisión
      this.amountError =
        `El monto no cubre la comisión ($${this.depositFee.toFixed(2)}). ` +
        `Debes depositar más de $${needed.toFixed(2)} para que el neto sea positivo.`;
    }
  }

  calculateFee(): void {
    if (this.depositMethod === 'bank') {
      this.depositFee = 0; // Sin comisión en depósitos bancarios
    } else if (this.depositMethod === 'cash') {
      this.depositFee = Math.max(this.depositAmount * 0.01, 10); // 1% mínimo $10
    } else if (this.depositMethod === 'check') {
      this.depositFee = 25; // Comisión fija por cheque
    }
  }

  canDeposit(): boolean {
    return (
      this.selectedAccount !== null &&
      this.depositAmount > 0 &&
      this.depositAmount <= 999999.99 &&
      this.amountError === ''
    );
  }

  generateReference(): void {
    if (!this.referenceNumber) {
      const timestamp = Date.now().toString().slice(-8);
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      this.referenceNumber = `DEP-${timestamp}-${random}`;
    }
  }

confirmDeposit(): void {
  if (!this.canDeposit() || !this.selectedAccount) return;

  this.generateReference();

  const methodText = this.depositMethod === 'bank' ? 'transferencia bancaria' :
                     this.depositMethod === 'cash' ? 'efectivo en sucursal' : 'cheque';

  // OJO: la comisión "real" se calcula en el servidor; aquí es orientativa para el diálogo
  this.calculateFee();
  const netAmount = this.depositAmount - this.depositFee;

  const ok = confirm(
    `¿Confirmar depósito de $${this.depositAmount.toFixed(2)} MXN por ${methodText}?\n\n` +
    `Cuenta: ${this.selectedAccount.descripcion_tipo}\n` +
    `Comisión estimada: $${this.depositFee.toFixed(2)}\n` +
    `Monto a recibir (estimado): $${netAmount.toFixed(2)}\n` +
    `Referencia: ${this.referenceNumber}`
  );
  if (!ok) return;

  const body = {
    idCuentaDestino: this.selectedAccount.id_cuenta,
    metodo: this.depositMethod,                 // 'bank' | 'cash' | 'check'
    monto: this.depositAmount,
    referencia: this.referenceNumber,
    descripcion: this.description || ''
  };

  this.http.post<any>('http://localhost:3000/api/deposito', body).subscribe({
    next: (resp) => {
      if (resp?.status === 'success') {
        // Generar y descargar PDF
        const payloadPDF = {
          tipo: 'deposito',
          folio: resp.idMovimiento,
          fecha: resp.fecha,
          origen: {},                                 // para depósito no hay "origen" externo
          destino: {
            nombre: 'Cuenta propia',
            banco: 'InnovaBank',
            numero_cuenta: this.selectedAccount!.numero_cuenta,
            alias: this.selectedAccount!.descripcion_tipo
          },
          monto: this.depositAmount,                  // monto bruto
          comision: resp.comision ?? 0,
          total: (this.depositAmount - (resp.comision ?? 0)),  // neto acreditado
          concepto: this.description || `Depósito (${methodText}) - Ref: ${this.referenceNumber}`
        };

        this.http.post('http://localhost:3000/api/comprobante', payloadPDF, { responseType: 'blob' })
          .subscribe({
            next: (blob) => {
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `comprobante_deposito_${resp.idMovimiento}.pdf`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              URL.revokeObjectURL(url);

              alert(
                `✅ Depósito realizado exitosamente\n\n` +
                `Referencia: ${this.referenceNumber}\n` +
                `Comisión: $${(resp.comision ?? 0).toFixed(2)}\n` +
                `Monto acreditado: $${(resp.neto ?? 0).toFixed(2)}\n` +
                `Nuevo saldo: $${(resp.saldoNuevo ?? 0).toFixed(2)}`
              );
              this.goBack();
            },
            error: () => {
              alert('Depósito OK, pero no se pudo generar el PDF');
              this.goBack();
            }
          });
      } else {
        alert('No se pudo completar el depósito');
      }
    },
    error: (err) => {
      alert(`Error: ${err?.error?.message || 'No se pudo completar el depósito'}`);
    }
  });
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