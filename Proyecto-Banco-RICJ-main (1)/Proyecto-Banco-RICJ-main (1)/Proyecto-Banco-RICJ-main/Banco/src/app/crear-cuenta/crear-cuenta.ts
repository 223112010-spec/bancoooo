import { Component, ChangeDetectorRef } from '@angular/core'; // 1. Añadimos ChangeDetectorRef
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { Api } from '../services/api'; 
// 2. Importamos las herramientas del Modal
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { TerminosYCondicionesComponent } from '../terminos-y-condiciones/terminos-y-condiciones';

@Component({
  selector: 'app-crear-cuenta',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule // 3. Añadimos MatDialogModule a los imports
  ],
  templateUrl: './crear-cuenta.html',
  styleUrls: ['./crear-cuenta.css']
})
export class CrearCuentaComponent {

  public cuentaModel = {
    nombre: '',
    apellidoPaterno: '',
    apellidoMaterno: '',
    telefono: '',
    email: '',
    fechaNacimiento: '',
    password: '',
    confirmPassword: ''
  };

  // 4. Añadimos la propiedad para el checkbox
  public aceptaTerminos: boolean = false;

  // 5. Inyectamos MatDialog y ChangeDetectorRef
  constructor(
    private router: Router, 
    private apiService: Api,
    public dialog: MatDialog,
    private cdr: ChangeDetectorRef // Necesario para el modo Zoneless
  ) { }

  onSubmit(form: NgForm): void {
    // 6. Añadimos la validación de los términos
    if (!this.aceptaTerminos) {
      alert('Debes aceptar los términos y condiciones.');
      return;
    }

    if (this.cuentaModel.password !== this.cuentaModel.confirmPassword) {
      alert('Las contraseñas no coinciden.');
      return;
    }

    if (form.valid) {
      console.log('Enviando datos de registro:', this.cuentaModel);
      this.apiService.register(this.cuentaModel).subscribe({
        next: (response) => {
          console.log('Registro exitoso:', response);
          alert('¡Cuenta creada exitosamente! Ahora serás redirigido al inicio de sesión.');
          this.router.navigate(['/login']); 
        },
        error: (err) => {
          console.error('Error en el registro:', err);
          alert(`Error al crear la cuenta: ${err.error?.message || 'Error desconocido'}`);
        }
      });
    } else {
      alert('Por favor, completa todos los campos requeridos correctamente.');
    }
  }

  // 7. Añadimos el método para abrir el Modal (el que tenías en solicitud-tarjeta)
  abrirTerminos(): void {
    const dialogRef = this.dialog.open(TerminosYCondicionesComponent, {
      width: '90%',
      maxWidth: '900px',
      height: '90%',
      panelClass: 'terminos-dialog-container',
      disableClose: true 
    });

    dialogRef.afterClosed().subscribe(resultado => {
      if (resultado === true) {
        this.aceptaTerminos = true;
        // Forzamos a Angular (en modo Zoneless) a que actualice la vista
        this.cdr.detectChanges(); 
      }
    });
  }

  // Tu lógica para subir archivos no cambia
  onUploadClick(event: MouseEvent): void {
    const btn = event.target as HTMLButtonElement;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,.pdf';
    input.onchange = () => {
      if (input.files && input.files.length > 0) {
        btn.textContent = 'Cargado';
        btn.style.background = '#4CAF50';
        btn.style.color = 'white';
      }
    };
    input.click();
  }
}