import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SolicitudTarjetaComponent } from './solicitud-tarjeta';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { FormsModule } from '@angular/forms';

describe('SolicitudTarjetaComponent', () => {
  let component: SolicitudTarjetaComponent;
  let fixture: ComponentFixture<SolicitudTarjetaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        SolicitudTarjetaComponent,
        HttpClientTestingModule,
        RouterTestingModule,
        FormsModule
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SolicitudTarjetaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});