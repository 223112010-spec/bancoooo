import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../services/api';
import { Auth } from '../services/auth';

@Component({
  selector: 'app-solicitud-tarjeta',
  standalone: true,
  imports: [ CommonModule, FormsModule ],
  templateUrl: './solicitud-tarjeta.html',
  styleUrls: ['./solicitud-tarjeta.css']
})
export class SolicitudTarjetaComponent implements OnInit {

  // Modelo extendido con TODOS tus campos originales
  public solicitudModel = {
    nombre: '',
    email: '',
    telefono: '',
    numeroId: '',
    curp: '',
    tipoTarjeta: 'Credito', 
    ingresosMensuales: undefined as number | undefined,
    historialCrediticio: 'Si',
    tipoCuenta: ''
  };

  constructor(
    private router: Router,
    private apiService: Api,
    private authService: Auth
  ) { }

  ngOnInit(): void {
    // Pre-llenamos lo que podamos del usuario logueado
    const userStr = localStorage.getItem('user'); 
    if (userStr) {
      const user = JSON.parse(userStr);
      this.solicitudModel.nombre = `${user.nombre || ''} ${user.apellido_paterno || ''}`.trim();
      this.solicitudModel.email = user.correo || ''; 
    }
  }

  onContinuar(): void {
    const userId = this.authService.getIdUsuario();
    
    if (!userId) {
      alert('Tu sesión ha expirado. Inicia sesión de nuevo.');
      this.router.navigate(['/login']);
      return;
    }

    // Validación simple
    if (!this.solicitudModel.nombre || !this.solicitudModel.numeroId || !this.solicitudModel.curp) {
      alert('Por favor completa tus datos personales (Nombre, ID, CURP).');
      return;
    }

    // Armamos el paquete de datos
    const payload = {
      userId: userId,
      ...this.solicitudModel, // Enviamos todo el objeto con los datos nuevos
      ingresosMensuales: this.solicitudModel.ingresosMensuales || 0
    };

    console.log('Enviando solicitud completa:', payload);

    this.apiService.solicitarTarjeta(payload).subscribe({
      next: (response) => {
        alert('✅ Solicitud enviada correctamente.\nEl ejecutivo revisará tus datos.');
        this.router.navigate(['/inicio-cliente']);
      },
      error: (err) => {
        console.error('Error:', err);
        alert('Ocurrió un error al enviar la solicitud.');
      }
    });
  }

  onCancelar(): void {
    this.router.navigate(['/inicio-cliente']);
  }
}