import { Routes } from '@angular/router';
import { LoginComponent } from './login/login'; 
import { CrearCuentaComponent } from './crear-cuenta/crear-cuenta';
import { SolicitudTarjetaComponent } from './solicitud-tarjeta/solicitud-tarjeta';
import { InicioCliente } from './inicio-cliente/inicio-cliente';
import { InicioEjecutivo } from './inicio-ejecutivo/inicio-ejecutivo';
import { InicioGerente } from './inicio-gerente/inicio-gerente';
import { OlvideContrasenaComponent } from './olvide-contraseña/olvide-contraseña';
// Importar los nuevos componentes de transacciones
import { TransferenciaComponent } from './transferencia/transferencia';
import { PagarTarjetaComponent } from './pagar-tarjeta/pagar-tarjeta';
import { DepositarComponent } from './depositar/depositar';
import { RetirarComponent } from './retirar/retirar';
import { ServiciosComponent } from './pagar-servicios/servicios';
import { PrestamoComponent } from './prestamo/prestamo';
import { InversionesComponent } from './inversiones/inversiones';

export const routes: Routes = [
    // Rutas principales
    {path: 'login', component: LoginComponent},
    { path: 'forgot-password', component: OlvideContrasenaComponent },
    {path: 'crear-cuenta', component: CrearCuentaComponent},
    {path: 'solicitud-tarjeta', component: SolicitudTarjetaComponent},
    {path: 'inicio-cliente', component: InicioCliente},
    {path: 'inicio-ejecutivo', component: InicioEjecutivo},
    {path: 'inicio-gerente', component: InicioGerente},

    // Rutas de transacciones del cliente
    {path: 'transferencia', component: TransferenciaComponent},
    {path: 'pagar-tarjeta', component: PagarTarjetaComponent},
    {path: 'depositar', component: DepositarComponent},
    {path: 'retirar', component: RetirarComponent},
    {path: 'servicios', component: ServiciosComponent},
    { path: 'prestamo', component: PrestamoComponent },
    {path: 'inversiones', component: InversionesComponent},
    {path: 'crear-cuenta', component: CrearCuentaComponent},

    // Rutas de Redirección
    { path: '', redirectTo: 'login', pathMatch: 'full' },
    { path: '**', redirectTo: 'login' }
];