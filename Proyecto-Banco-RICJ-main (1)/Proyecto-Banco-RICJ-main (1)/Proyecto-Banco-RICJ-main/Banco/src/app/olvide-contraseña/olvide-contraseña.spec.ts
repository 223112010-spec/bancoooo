import { ComponentFixture, TestBed } from '@angular/core/testing';
// Importamos la clase desde el archivo con ñ
import { OlvideContrasenaComponent } from './olvide-contraseña';
// Necesarios porque tu constructor usa HttpClient y Router
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';

describe('OlvideContrasenaComponent', () => {
  let component: OlvideContrasenaComponent;
  let fixture: ComponentFixture<OlvideContrasenaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      // Importamos el componente y los módulos de prueba
      imports: [
        OlvideContrasenaComponent,
        HttpClientTestingModule,
        RouterTestingModule
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(OlvideContrasenaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});