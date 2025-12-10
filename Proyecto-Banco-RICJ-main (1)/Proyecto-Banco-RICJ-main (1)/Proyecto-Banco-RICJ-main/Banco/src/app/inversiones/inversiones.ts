import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../services/api';
import { Auth } from '../services/auth';

interface InvestmentOption {
  id: number;
  name: string;
  type: string;
  minAmount: number;
  expectedReturn: number;
  term: number;
  risk: string;
  description: string;
  icon: string;
}

interface Cuenta {
  id_cuenta: number;
  descripcion_tipo: string;
  numero_cuenta: string;
  saldo: number;
}

@Component({
  selector: 'app-inversiones',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './inversiones.html',
  styleUrls: ['./inversiones.css']
})
export class InversionesComponent implements OnInit {

  investmentOptions: InvestmentOption[] = [];
  selectedInvestment: InvestmentOption | null = null;
  investmentAmount: number = 0;
  investmentTerm: number = 12;
  sourceAccount: string = '';
  cuentasOrigen: Cuenta[] = [];
  cuentaSeleccionada: Cuenta | null = null;
  expectedEarnings: number = 0;
  totalReturn: number = 0;
  amountError: string = '';

  constructor(
    private router: Router,
    private apiService: Api,
    private authService: Auth
  ) {}

  ngOnInit(): void {
    this.loadInvestmentOptions();
    this.cargarCuentasUsuario();
  }

  cargarCuentasUsuario(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) {
      this.authService.logout();
      return;
    }

    this.apiService.getDatosCliente(idUsuario).subscribe({
      next: (data: any) => {
        this.cuentasOrigen = data.cuentas.filter((c: Cuenta) => 
          c.descripcion_tipo === 'Cuenta de Ahorro'
        );

        if (this.cuentasOrigen.length > 0) {
          this.cuentaSeleccionada = this.cuentasOrigen[0];
          this.sourceAccount = this.cuentaSeleccionada.id_cuenta.toString();
        } else {
          alert('No tienes cuentas disponibles para invertir');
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

  onSourceAccountChange(): void {
    const idCuenta = parseInt(this.sourceAccount);
    this.cuentaSeleccionada = this.cuentasOrigen.find(c => c.id_cuenta === idCuenta) || null;
    this.validateAmount();
  }

  loadInvestmentOptions(): void {
    this.investmentOptions = [
      {
        id: 1,
        name: 'Pagaré Bancario',
        type: 'Renta Fija',
        minAmount: 10000,
        expectedReturn: 8.5,
        term: 12,
        risk: 'Bajo',
        description: 'Inversión segura con rendimiento garantizado',
        icon: '📜'
      },
      {
        id: 2,
        name: 'CETES',
        type: 'Gubernamental',
        minAmount: 100,
        expectedReturn: 10.5,
        term: 6,
        risk: 'Muy Bajo',
        description: 'Respaldado por el gobierno mexicano',
        icon: '🏛️'
      },
      {
        id: 3,
        name: 'Fondo de Inversión',
        type: 'Renta Variable',
        minAmount: 5000,
        expectedReturn: 15,
        term: 24,
        risk: 'Medio',
        description: 'Diversificación en acciones y bonos',
        icon: '📊'
      },
      {
        id: 4,
        name: 'Cuenta de Ahorro Plus',
        type: 'Renta Fija',
        minAmount: 1000,
        expectedReturn: 5,
        term: 1,
        risk: 'Muy Bajo',
        description: 'Liquidez inmediata con rendimientos',
        icon: '💰'
      },
      {
        id: 5,
        name: 'Bonos Corporativos',
        type: 'Renta Fija',
        minAmount: 50000,
        expectedReturn: 12,
        term: 18,
        risk: 'Medio',
        description: 'Financiamiento a empresas AAA',
        icon: '🏢'
      },
      {
        id: 6,
        name: 'ETF Internacional',
        type: 'Renta Variable',
        minAmount: 20000,
        expectedReturn: 18,
        term: 36,
        risk: 'Alto',
        description: 'Exposición a mercados globales',
        icon: '🌍'
      }
    ];
  }

  onInvestmentChange(): void {
    this.investmentAmount = 0;
    this.expectedEarnings = 0;
    this.totalReturn = 0;
    this.amountError = '';
    if (this.selectedInvestment) {
      this.investmentTerm = this.selectedInvestment.term;
    }
  }

  validateAmount(): void {
    this.amountError = '';

    if (!this.selectedInvestment) {
      this.amountError = 'Selecciona un producto de inversión';
      return;
    }

    const availableBalance = this.cuentaSeleccionada?.saldo || 0;

    if (this.investmentAmount < this.selectedInvestment.minAmount) {
      this.amountError = `El monto mínimo es $${this.selectedInvestment.minAmount.toLocaleString()}`;
    } else if (this.investmentAmount > availableBalance) {
      this.amountError = `Saldo insuficiente. Disponible: $${availableBalance.toFixed(2)}`;
    } else if (this.investmentAmount <= 0) {
      this.amountError = 'El monto debe ser mayor a $0';
    }

    this.calculateReturns();
  }

  calculateReturns(): void {
    if (!this.selectedInvestment || this.investmentAmount <= 0) {
      this.expectedEarnings = 0;
      this.totalReturn = 0;
      return;
    }

    // Cálculo de rendimiento: Monto * (Tasa/100) * (Plazo/12)
    const annualReturn = this.investmentAmount * (this.selectedInvestment.expectedReturn / 100);
    this.expectedEarnings = annualReturn * (this.investmentTerm / 12);
    this.totalReturn = this.investmentAmount + this.expectedEarnings;
  }

  get availableBalance(): number {
    return this.cuentaSeleccionada?.saldo || 0;
  }

  canInvest(): boolean {
    return (
      this.selectedInvestment !== null &&
      this.cuentaSeleccionada !== null &&
      this.investmentAmount >= this.selectedInvestment.minAmount &&
      this.investmentAmount <= this.availableBalance &&
      this.amountError === ''
    );
  }

  confirmInvestment(): void {
    if (!this.canInvest() || !this.selectedInvestment) return;

    const confirmed = confirm(
      `¿Confirmar inversión?\n\n` +
      `Producto: ${this.selectedInvestment.name}\n` +
      `Monto: $${this.investmentAmount.toFixed(2)}\n` +
      `Plazo: ${this.investmentTerm} meses\n` +
      `Rendimiento esperado: ${this.selectedInvestment.expectedReturn}% anual\n` +
      `Ganancia estimada: $${this.expectedEarnings.toFixed(2)}\n` +
      `Total al vencimiento: $${this.totalReturn.toFixed(2)}\n` +
      `Nivel de riesgo: ${this.selectedInvestment.risk}`
    );

    if (confirmed) {
      const inversionData = {
        product: this.selectedInvestment.name,
        amount: this.investmentAmount,
        term: this.investmentTerm,
        expectedReturn: this.selectedInvestment.expectedReturn,
        expectedEarnings: this.expectedEarnings,
        totalReturn: this.totalReturn,
        sourceAccount: this.cuentaSeleccionada,
        risk: this.selectedInvestment.risk
      };

      console.log('Inversión confirmada:', inversionData);

      alert(
        `✅ ¡Inversión realizada exitosamente!\n\n` +
        `Contrato: INV-${Date.now()}\n` +
        `Producto: ${this.selectedInvestment.name}\n` +
        `Monto invertido: $${this.investmentAmount.toFixed(2)}\n` +
        `Plazo: ${this.investmentTerm} meses\n` +
        `Rendimiento: ${this.selectedInvestment.expectedReturn}% anual\n` +
        `Ganancia estimada: $${this.expectedEarnings.toFixed(2)}\n` +
        `Total esperado: $${this.totalReturn.toFixed(2)}\n\n` +
        `Recibirás un contrato por correo electrónico.`
      );

      this.goBack();
    }
  }

  getRiskColor(risk: string): string {
    switch(risk) {
      case 'Muy Bajo': return '#4caf50';
      case 'Bajo': return '#8bc34a';
      case 'Medio': return '#ff9800';
      case 'Alto': return '#f44336';
      default: return '#9e9e9e';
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