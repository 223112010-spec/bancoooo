import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../services/api';
import { Auth } from '../services/auth';

interface LoanOption {
  id: number;
  name: string;
  maxAmount: number;
  minRate: number;
  maxRate: number;
  minTerm: number;
  maxTerm: number;
  description: string;
}

interface Cuenta {
  id_cuenta: number;
  descripcion_tipo: string;
  numero_cuenta: string;
  saldo: number;
}

@Component({
  selector: 'app-prestamo',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './prestamo.html',
  styleUrls: ['./prestamo.css']
})
export class PrestamoComponent implements OnInit {

  loanOptions: LoanOption[] = [];
  selectedLoan: LoanOption;
  loanAmount: number = 0;
  loanTerm: number = 12;
  interestRate: number = 0;
  monthlyPayment: number = 0;
  totalInterest: number = 0;
  totalPayment: number = 0;
  destinationAccount: string = '';
  cuentasDestino: Cuenta[] = [];
  cuentaSeleccionada: Cuenta | null = null;
  loanPurpose: string = '';
  amountError: string = '';

  constructor(
    private router: Router,
    private apiService: Api,
    private authService: Auth
  ) {
    // Préstamo Personal por defecto
    this.selectedLoan = {
      id: 1,
      name: 'Préstamo Personal',
      maxAmount: 300000,
      minRate: 12,
      maxRate: 24,
      minTerm: 6,
      maxTerm: 60,
      description: 'Para cualquier necesidad personal'
    };
  }

  ngOnInit(): void {
    this.loadLoanOptions();
    this.cargarCuentasUsuario();
    
    const personal = this.loanOptions.find(l => l.name === 'Préstamo Personal');
    if (personal) {
      this.selectedLoan = personal;
    }
    this.loanTerm = this.selectedLoan.minTerm;
  }

  cargarCuentasUsuario(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) {
      this.authService.logout();
      return;
    }

    this.apiService.getDatosCliente(idUsuario).subscribe({
      next: (data: any) => {
        // Filtrar solo cuentas de ahorro para recibir el préstamo
        this.cuentasDestino = data.cuentas.filter((c: Cuenta) => 
          c.descripcion_tipo === 'Cuenta de Ahorro'
        );

        // Seleccionar la primera cuenta por defecto
        if (this.cuentasDestino.length > 0) {
          this.cuentaSeleccionada = this.cuentasDestino[0];
          this.destinationAccount = this.cuentaSeleccionada.id_cuenta.toString();
        } else {
          alert('No tienes cuentas disponibles para recibir el préstamo');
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

  onDestinationAccountChange(): void {
    const idCuenta = parseInt(this.destinationAccount);
    this.cuentaSeleccionada = this.cuentasDestino.find(c => c.id_cuenta === idCuenta) || null;
  }

  loadLoanOptions(): void {
    this.loanOptions = [
      {
        id: 1,
        name: 'Préstamo Personal',
        maxAmount: 300000,
        minRate: 12,
        maxRate: 24,
        minTerm: 6,
        maxTerm: 60,
        description: 'Para cualquier necesidad personal'
      },
      {
        id: 2,
        name: 'Préstamo de Nómina',
        maxAmount: 150000,
        minRate: 9,
        maxRate: 15,
        minTerm: 12,
        maxTerm: 48,
        description: 'Descuento vía nómina, mejores tasas'
      },
      {
        id: 3,
        name: 'Préstamo Automotriz',
        maxAmount: 500000,
        minRate: 10,
        maxRate: 18,
        minTerm: 12,
        maxTerm: 60,
        description: 'Para la compra de vehículo nuevo o usado'
      },
      {
        id: 4,
        name: 'Préstamo de Emergencia',
        maxAmount: 50000,
        minRate: 15,
        maxRate: 30,
        minTerm: 3,
        maxTerm: 24,
        description: 'Aprobación inmediata, montos menores'
      }
    ];
  }

  onLoanChange(): void {
    this.loanAmount = 0;
    this.loanTerm = this.selectedLoan.minTerm;
    this.monthlyPayment = 0;
    this.totalInterest = 0;
    this.totalPayment = 0;
    this.amountError = '';
    this.calculateInterestRate();
  }

  calculateInterestRate(): void {
    if (!this.selectedLoan || this.loanAmount <= 0) return;

    // Calcular tasa según monto y plazo
    const amountFactor = this.loanAmount / this.selectedLoan.maxAmount;
    const termFactor = this.loanTerm / this.selectedLoan.maxTerm;

    // Menor monto y mayor plazo = mejor tasa
    const rateRange = this.selectedLoan.maxRate - this.selectedLoan.minRate;
    this.interestRate = this.selectedLoan.minRate + (rateRange * (amountFactor + (1 - termFactor)) / 2);
    this.interestRate = Math.round(this.interestRate * 100) / 100;
  }

  calculateLoan(): void {
    this.amountError = '';

    if (!this.selectedLoan) {
      this.amountError = 'Tipo de préstamo no disponible';
      return;
    }

    if (this.loanAmount <= 0) {
      this.amountError = 'El monto debe ser mayor a $0';
      return;
    }

    if (this.loanAmount > this.selectedLoan.maxAmount) {
      this.amountError = `El monto máximo para este préstamo es $${this.selectedLoan.maxAmount.toLocaleString()}`;
      return;
    }

    if (this.loanAmount < 1000) {
      this.amountError = 'El monto mínimo es $1,000';
      return;
    }

    if (this.loanTerm < this.selectedLoan.minTerm || this.loanTerm > this.selectedLoan.maxTerm) {
      this.amountError = `El plazo debe estar entre ${this.selectedLoan.minTerm} y ${this.selectedLoan.maxTerm} meses`;
      return;
    }

    // Calcular tasa de interés
    this.calculateInterestRate();

    // Fórmula de amortización: M = P * [r(1+r)^n] / [(1+r)^n - 1]
    const monthlyRate = this.interestRate / 100 / 12;
    const numerator = this.loanAmount * monthlyRate * Math.pow(1 + monthlyRate, this.loanTerm);
    const denominator = Math.pow(1 + monthlyRate, this.loanTerm) - 1;

    this.monthlyPayment = numerator / denominator;
    this.totalPayment = this.monthlyPayment * this.loanTerm;
    this.totalInterest = this.totalPayment - this.loanAmount;
  }

  canRequestLoan(): boolean {
    return (
      this.selectedLoan !== null &&
      this.loanAmount >= 1000 &&
      this.loanAmount <= this.selectedLoan.maxAmount &&
      this.loanTerm >= this.selectedLoan.minTerm &&
      this.loanTerm <= this.selectedLoan.maxTerm &&
      this.loanPurpose.length >= 10 &&
      this.monthlyPayment > 0 &&
      this.amountError === '' &&
      this.cuentaSeleccionada !== null
    );
  }

  confirmLoan(): void {
    if (!this.canRequestLoan() || !this.selectedLoan) return;

    const confirmed = confirm(
      `¿Confirmar solicitud de préstamo?\n\n` +
      `Tipo: ${this.selectedLoan.name}\n` +
      `Monto: $${this.loanAmount.toFixed(2)}\n` +
      `Plazo: ${this.loanTerm} meses\n` +
      `Tasa: ${this.interestRate}% anual\n` +
      `Pago mensual: $${this.monthlyPayment.toFixed(2)}\n` +
      `Total a pagar: $${this.totalPayment.toFixed(2)}\n` +
      `Intereses: $${this.totalInterest.toFixed(2)}\n\n` +
      `El monto se depositará en tu ${this.cuentaSeleccionada?.descripcion_tipo}`
    );

    if (confirmed) {
      // TODO: Llamar al endpoint del backend para crear la solicitud
      const solicitudData = {
        loanType: this.selectedLoan.name,
        amount: this.loanAmount,
        term: this.loanTerm,
        interestRate: this.interestRate,
        monthlyPayment: this.monthlyPayment,
        totalPayment: this.totalPayment,
        totalInterest: this.totalInterest,
        destinationAccount: this.cuentaSeleccionada,
        purpose: this.loanPurpose
      };

      console.log('Solicitud de préstamo confirmada:', solicitudData);

      alert(
        `✅ Solicitud de préstamo enviada exitosamente\n\n` +
        `Folio: LOAN-${Date.now()}\n` +
        `Monto: $${this.loanAmount.toFixed(2)}\n` +
        `Pago mensual: $${this.monthlyPayment.toFixed(2)}\n\n` +
        `Recibirás una respuesta en 24-48 horas hábiles.\n` +
        `Te notificaremos por email y SMS.`
      );
      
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