import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../services/api';
import { Auth } from '../services/auth';

interface CreditCard {
  id_tarjeta: number;
  numero_tarjeta: string;
  lastDigits: string;
  tipo: string;
  limite_credito: number;
  currentDebt: number;
  minimumPayment: number;
  dueDate: string;
  id_cuenta: number;
}

interface Cuenta {
  id_cuenta: number;
  descripcion_tipo: string;
  numero_cuenta: string;
  saldo: number;
  tarjeta?: any;
}

@Component({
  selector: 'app-pagar-tarjeta',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './pagar-tarjeta.html',
  styleUrls: ['./pagar-tarjeta.css']
})
export class PagarTarjetaComponent implements OnInit {

  creditCards: CreditCard[] = [];
  selectedCard: CreditCard | null = null;
  paymentAmount: number = 0;
  paymentType: string = 'partial'; // 'partial' o 'total'
  sourceAccount: string = '';
  cuentasOrigen: Cuenta[] = [];
  cuentaOrigenSeleccionada: Cuenta | null = null;
  paymentFee: number = 0;
  amountError: string = '';

  constructor(
    private router: Router,
    private apiService: Api,
    private authService: Auth
  ) {}

  ngOnInit(): void {
    this.cargarDatosUsuario();
  }

  cargarDatosUsuario(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) {
      this.authService.logout();
      return;
    }

    this.apiService.getDatosCliente(idUsuario).subscribe({
      next: (data: any) => {
        // Filtrar cuentas de ahorro (para usar como origen del pago)
        this.cuentasOrigen = data.cuentas.filter((c: Cuenta) => 
          c.descripcion_tipo === 'Cuenta de Ahorro'
        );

        // Filtrar tarjetas de crédito (para pagar)
        this.creditCards = data.cuentas
          .filter((c: Cuenta) => 
            c.descripcion_tipo === 'Tarjeta de Crédito' && c.tarjeta
          )
          .map((c: Cuenta) => {
            const tarjeta = c.tarjeta;
            // Calcular deuda simulada (límite - saldo disponible)
            const deudaActual = tarjeta.limite_credito ? tarjeta.limite_credito - c.saldo : 0;
            const pagoMinimo = deudaActual * 0.05; // 5% de la deuda

            return {
              id_tarjeta: tarjeta.id_tarjeta || 0,
              numero_tarjeta: tarjeta.numero_tarjeta || '',
              lastDigits: tarjeta.numero_tarjeta ? tarjeta.numero_tarjeta.slice(-4) : '****',
              tipo: tarjeta.tipo || 'Crédito',
              limite_credito: tarjeta.limite_credito || 0,
              currentDebt: deudaActual,
              minimumPayment: pagoMinimo,
              dueDate: '15 de Diciembre 2024', // Fecha fija por ahora
              id_cuenta: c.id_cuenta
            };
          });

        // Seleccionar primera cuenta de ahorro por defecto
        if (this.cuentasOrigen.length > 0) {
          this.cuentaOrigenSeleccionada = this.cuentasOrigen[0];
          this.sourceAccount = this.cuentaOrigenSeleccionada.id_cuenta.toString();
        }

        // Verificar si tiene tarjetas de crédito
        if (this.creditCards.length === 0) {
          alert('No tienes tarjetas de crédito para pagar');
          this.goBack();
        }
      },
      error: (err: any) => {
        console.error('Error al cargar datos:', err);
        alert('Error al cargar tus tarjetas');
        this.goBack();
      }
    });
  }

  onSourceAccountChange(): void {
    const idCuenta = parseInt(this.sourceAccount);
    this.cuentaOrigenSeleccionada = this.cuentasOrigen.find(c => c.id_cuenta === idCuenta) || null;
    this.validateAmount();
  }

  onCardChange(): void {
    this.paymentAmount = 0;
    this.paymentFee = 0;
    this.amountError = '';
    this.paymentType = 'partial';
  }

  onPaymentTypeChange(): void {
    this.amountError = '';
    if (this.paymentType === 'total' && this.selectedCard) {
      this.paymentAmount = this.selectedCard.currentDebt;
    } else {
      this.paymentAmount = 0;
    }
    this.validateAmount();
  }

  validateAmount(): void {
    this.amountError = '';

    if (!this.selectedCard) {
      this.amountError = 'Debes seleccionar una tarjeta';
      return;
    }

    const availableBalance = this.cuentaOrigenSeleccionada?.saldo || 0;

    if (this.paymentAmount < this.selectedCard.minimumPayment) {
      this.amountError = `El pago mínimo es $${this.selectedCard.minimumPayment.toFixed(2)}`;
    } else if (this.paymentAmount > this.selectedCard.currentDebt) {
      this.amountError = 'No puedes pagar más de la deuda actual';
    } else if (this.paymentAmount > availableBalance) {
      this.amountError = 'El monto excede tu saldo disponible';
    } else if (this.paymentAmount <= 0) {
      this.amountError = 'El monto debe ser mayor a $0';
    }

    // Sin comisión en pagos de tarjeta
    this.paymentFee = 0;
  }

  get availableBalance(): number {
    return this.cuentaOrigenSeleccionada?.saldo || 0;
  }

  canPay(): boolean {
    return (
      this.selectedCard !== null &&
      this.cuentaOrigenSeleccionada !== null &&
      this.paymentAmount >= this.selectedCard.minimumPayment &&
      this.paymentAmount <= this.selectedCard.currentDebt &&
      this.paymentAmount <= this.availableBalance &&
      this.amountError === ''
    );
  }

  confirmPayment(): void {
    if (!this.canPay() || !this.selectedCard) return;

    const paymentTypeText = this.paymentType === 'total' ? 'total' : 'parcial';
    const confirmed = confirm(
      `¿Confirmar pago ${paymentTypeText} de $${this.paymentAmount.toFixed(2)} MXN a la tarjeta ****${this.selectedCard.lastDigits}?\n\n` +
      `Se descontará de tu ${this.cuentaOrigenSeleccionada?.descripcion_tipo}`
    );

    if (confirmed) {
      // TODO: Llamar al endpoint del backend para realizar el pago
      console.log('Pago de tarjeta confirmado:', {
        card: this.selectedCard,
        amount: this.paymentAmount,
        type: this.paymentType,
        sourceAccount: this.cuentaOrigenSeleccionada
      });

      alert('✅ Pago de tarjeta realizado exitosamente');
      this.goBack();
    }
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