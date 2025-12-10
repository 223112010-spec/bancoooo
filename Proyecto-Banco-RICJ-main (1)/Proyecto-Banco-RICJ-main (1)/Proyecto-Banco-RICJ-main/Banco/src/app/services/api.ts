import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class Api {
  private apiUrl = 'http://localhost:3000/api';
  private serverUrl = 'http://localhost:3000'; // Base URL for endpoints like /login

  constructor(private http: HttpClient) { }

  getDatosCliente(idUsuario: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/dashboard/cliente/${idUsuario}`);
  }

  getDatosGerente(idUsuario: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/dashboard/gerente/${idUsuario}`);
  }

  getDatosEjecutivo(idUsuario: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/dashboard/ejecutivo/${idUsuario}`);
  }

  register(userData: any): Observable<any> {
    return this.http.post<any>(`${this.serverUrl}/api/register`, userData);
  }

  // =================================================================
  // ==      NUEVO MÉTODO AÑADIDO PARA SOLICITAR TARJETA          ==
  // =================================================================
  /**
   * Llama al endpoint /api/solicitud-tarjeta para crear una tarjeta o una solicitud.
   * @param solicitudData Objeto con { userId: number, tipoTarjeta: string, ingresosMensuales?: number }
   */
  solicitarTarjeta(solicitudData: { userId: number, tipoTarjeta: string, ingresosMensuales?: number }): Observable<any> {
    // This endpoint is under /api
    return this.http.post<any>(`${this.serverUrl}/api/solicitud-tarjeta`, solicitudData);
  }
}