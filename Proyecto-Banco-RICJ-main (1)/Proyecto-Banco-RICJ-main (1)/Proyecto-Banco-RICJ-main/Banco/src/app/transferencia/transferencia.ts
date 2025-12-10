import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Api } from '../services/api';
import { Auth } from '../services/auth';

interface Beneficiary {
  id_beneficiario?: number;
  nombre: string;
  numero_cuenta: string;
  banco: string;
  alias?: string;
}

interface Cuenta {
  id_cuenta: number;
  descripcion_tipo: string;
  numero_cuenta: string;
  saldo: number;
}

@Component({
  selector: 'app-transferencia',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './transferencia.html',
  styleUrls: ['./transferencia.css']
})
export class TransferenciaComponent implements OnInit {

  beneficiaries: Beneficiary[] = [];
  selectedBeneficiary: Beneficiary | null = null;
  transferAmount: number = 0;
  transferConcept: string = '';
  
  // Manejo de cuentas origen
  cuentasUsuario: Cuenta[] = [];
  cuentaSeleccionada: Cuenta | null = null;
  sourceAccount: string = ''; // Guardará el ID como string para el select

  transferFee: number = 0;
  amountError: string = '';
  showAddBeneficiaryForm: boolean = false;
  
  // Nuevo beneficiario
  newBeneficiary = {
    nombre: '',
    numero_cuenta: '',
    banco: 'InnovaBank',
    alias: ''
  };
  
  cuentaVerificada: boolean = false;
  mensajeVerificacion: string = '';
  esBancoExterno: boolean = false;

  constructor(
    private router: Router,
    private http: HttpClient,
    private apiService: Api,
    private authService: Auth
  ) {}

  ngOnInit(): void {
    this.cargarCuentasUsuario();
    this.loadBeneficiaries();
  }

  // --- CARGA DE DATOS ---

  cargarCuentasUsuario(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) {
      this.authService.logout();
      return;
    }

    this.apiService.getDatosCliente(idUsuario).subscribe({
      next: (data: any) => {
        this.cuentasUsuario = data.cuentas;
        if (this.cuentasUsuario.length > 0) {
          // Seleccionar la primera cuenta por defecto
          this.cuentaSeleccionada = this.cuentasUsuario[0];
          this.sourceAccount = this.cuentaSeleccionada.id_cuenta.toString();
        }
      },
      error: (err: any) => {
        console.error('Error al cargar cuentas:', err);
        alert('Error al cargar tus cuentas. Por favor reinicia sesión.');
      }
    });
  }

  loadBeneficiaries(): void {
    const idUsuario = this.authService.getIdUsuario();
    if (!idUsuario) return;

    this.http.get<any>(`http://localhost:3000/api/beneficiarios/${idUsuario}`).subscribe({
      next: (response) => {
        if (response.status === 'success') {
          this.beneficiaries = response.beneficiarios.map((b: any) => ({
            id_beneficiario: b.id_beneficiario,
            nombre: b.nombre,
            numero_cuenta: b.numero_cuenta,
            banco: b.banco,
            alias: b.alias
          }));
        }
      },
      error: (err) => {
        console.error('Error al cargar beneficiarios:', err);
      }
    });
  }

  // --- EVENTOS DE CAMBIO ---

  onSourceAccountChange(): void {
    const idCuenta = parseInt(this.sourceAccount);
    this.cuentaSeleccionada = this.cuentasUsuario.find(c => c.id_cuenta === idCuenta) || null;
    this.validateAmount();
  }

  onBeneficiaryChange(): void {
    this.amountError = '';
    this.verificarTipoCuenta();
  }

  verificarTipoCuenta(): void {
    if (!this.selectedBeneficiary) return;
    
    this.esBancoExterno = this.selectedBeneficiary.banco !== 'InnovaBank';
    
    if (this.esBancoExterno) {
      this.mensajeVerificacion = `⚠️ Transferencia a banco externo: ${this.selectedBeneficiary.banco}`;
      this.cuentaVerificada = true; // Asumimos verificado si es externo (CLABE)
    } else {
      // Verificar cuenta interna
      this.http.get<any>(`http://localhost:3000/api/verificar-cuenta/${this.selectedBeneficiary.numero_cuenta}`).subscribe({
        next: (response) => {
          if (response.existe) {
            this.cuentaVerificada = true;
            this.mensajeVerificacion = `✅ Cuenta verificada: ${response.titular}`;
          } else {
            this.cuentaVerificada = false;
            this.mensajeVerificacion = '❌ Esta cuenta no existe en InnovaBank';
          }
        },
        error: () => {
          this.mensajeVerificacion = '⚠️ No se pudo verificar la cuenta';
          this.cuentaVerificada = false;
        }
      });
    }
  }

  // --- VALIDACIONES ---

  validateAmount(): void {
    this.amountError = '';
    const availableBalance = this.cuentaSeleccionada?.saldo || 0;
    
    // Calcular comisión
    // Regla de ejemplo: 0.5% del monto, mínimo 5 pesos. Ajusta según necesites.
    this.transferFee = this.transferAmount > 0 ? Math.max(this.transferAmount * 0.005, 5) : 0;
    
    if (this.transferAmount <= 0) {
      this.amountError = 'El monto debe ser mayor a $0';
    } else if (this.transferAmount > availableBalance) {
      this.amountError = 'El monto excede tu saldo disponible';
    } else if ((this.transferAmount + this.transferFee) > availableBalance) {
      this.amountError = 'El monto + comisión excede tu saldo disponible';
    }
  }

  get availableBalance(): number {
    return this.cuentaSeleccionada?.saldo || 0;
  }

  canTransfer(): boolean {
    return (
      this.selectedBeneficiary !== null &&
      this.transferAmount > 0 &&
      this.cuentaSeleccionada !== null &&
      this.amountError === '' &&
      this.cuentaVerificada
    );
  }

  // --- GESTIÓN DE BENEFICIARIOS ---

  addBeneficiary(): void {
    this.showAddBeneficiaryForm = true;
  }

  cancelAddBeneficiary(): void {
    this.showAddBeneficiaryForm = false;
    this.newBeneficiary = {
      nombre: '',
      numero_cuenta: '',
      banco: 'InnovaBank',
      alias: ''
    };
    this.mensajeVerificacion = '';
    this.cuentaVerificada = false;
  }

  private cleanCuenta(v: string) {
    return (v || '').replace(/\s+/g,'').trim();
  }

  verificarCuentaNueva(): void {
    this.mensajeVerificacion = '';
    const cuenta = this.cleanCuenta(this.newBeneficiary.numero_cuenta);

    if (cuenta.length < 10) {
      this.cuentaVerificada = false;
      this.mensajeVerificacion = 'Número de cuenta inválido';
      return;
    }

    if (this.newBeneficiary.banco === 'InnovaBank') {
      this.http.get<any>(`http://localhost:3000/api/verificar-cuenta/${cuenta}`).subscribe({
        next: (response) => {
          if (response.existe) {
            this.cuentaVerificada = true;
            this.mensajeVerificacion = `✅ Cuenta encontrada: ${response.titular}`;
            if (!this.newBeneficiary.nombre) this.newBeneficiary.nombre = response.titular;
          } else {
            this.cuentaVerificada = false;
            this.mensajeVerificacion = '❌ Esta cuenta no existe en InnovaBank';
          }
        },
        error: () => {
          this.cuentaVerificada = false;
          this.mensajeVerificacion = '⚠️ Error al verificar cuenta';
        }
      });
    } else {
      this.cuentaVerificada = true;
      this.mensajeVerificacion = `⚠️ Banco externo: ${this.newBeneficiary.banco}`;
    }
  }

  guardarBeneficiario(): void {
    const idUsuario = this.authService.getIdUsuario();
    const payload = {
      idUsuario,
      nombre: (this.newBeneficiary.nombre||'').trim(),
      numeroCuenta: this.cleanCuenta(this.newBeneficiary.numero_cuenta),
      banco: (this.newBeneficiary.banco||'').trim(),
      alias: (this.newBeneficiary.alias||'').trim()
    };

    this.http.post<any>('http://localhost:3000/api/beneficiarios', payload).subscribe({
      next: () => { 
        alert('✅ Beneficiario agregado'); 
        this.loadBeneficiaries(); 
        this.cancelAddBeneficiary(); 
      },
      error: (err) => {
        const msg = err?.error?.message || 'No se pudo agregar el beneficiario';
        alert(`Error: ${msg}`);
      }
    });
  }

  // --- LÓGICA DE TRANSFERENCIA (CONFIRMACIÓN Y ENVÍO) ---

  confirmTransfer(): void {
    if (!this.canTransfer()) return;

    const totalAmount = this.transferAmount + this.transferFee;
    const bancoMensaje = this.esBancoExterno ? `\n⚠️ Transferencia a banco externo: ${this.selectedBeneficiary?.banco}` : '';

    const confirmed = confirm(
      `¿Confirmar transferencia?\n\n` +
      `Beneficiario: ${this.selectedBeneficiary?.nombre}\n` +
      `Cuenta: ${this.selectedBeneficiary?.numero_cuenta}${bancoMensaje}\n` +
      `Monto: $${this.transferAmount.toFixed(2)}\n` +
      `Comisión: $${this.transferFee.toFixed(2)}\n` +
      `Total a debitar: $${totalAmount.toFixed(2)}\n` +
      `Concepto: ${this.transferConcept || 'Sin concepto'}`
    );

    if (confirmed) {
      const transferData = {
        idCuentaOrigen: this.cuentaSeleccionada?.id_cuenta,
        numeroCuentaDestino: this.selectedBeneficiary?.numero_cuenta,
        monto: this.transferAmount,
        comision: this.transferFee,
        concepto: this.transferConcept,
        nombreBeneficiario: this.selectedBeneficiary?.nombre,
        banco: this.selectedBeneficiary?.banco
      };

      this.http.post<any>('http://localhost:3000/api/transferencia', transferData).subscribe({
        next: (response) => {
          if (response.status === 'success') {
            
            alert(
              `✅ Transferencia realizada exitosamente\n\n` +
              `Folio: ${response.idMovimiento}\n` +
              `Nuevo saldo: $${response.saldoRestante.toFixed(2)}\n\n` +
              `El comprobante se descargará automáticamente.`
            );
            
            // --- AQUÍ ESTÁ LA CORRECCIÓN CLAVE ---
            // Si el backend nos mandó el PDF en Base64, lo descargamos
            if (response.pdfBase64) {
              this.descargarPDF(response.pdfBase64, `Comprobante_${response.idMovimiento}.pdf`);
            }
            
            this.goBack();
          }
        },
        error: (err) => {
          const msg = err.error?.message || 'Error desconocido';
          alert(`❌ Error al transferir: ${msg}`);
        }
      });
    }
  }

  // --- FUNCIÓN AUXILIAR PARA DESCARGAR EL PDF ---
  // Convierte el string Base64 que manda el servidor en un archivo descargable
  descargarPDF(base64: string, nombreArchivo: string) {
    try {
      const byteCharacters = atob(base64);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'application/pdf' });

      // Crear link invisible y forzar clic
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(blob);
      link.download = nombreArchivo;
      link.click();
      
      // Limpieza
      window.URL.revokeObjectURL(link.href);
    } catch (e) {
      console.error("Error al descargar PDF:", e);
      alert("La transferencia se hizo, pero hubo un error al descargar el PDF.");
    }
  }

  goBack(): void {
    this.router.navigate(['/inicio-cliente']);
  }

  logout(): void {
    if (confirm('¿Deseas cerrar sesión?')) {
      this.authService.logout();
      this.router.navigate(['/login']);
    }
  }
}