import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SignupPage } from './signup';
import { AuthService } from '../../auth.service';

describe('SignupPage', () => {
  let component: SignupPage;
  let fixture: ComponentFixture<SignupPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SignupPage],
      providers: [
        {
          provide: AuthService,
          useValue: {
            hasActiveSession: async () => false,
            getLocationCatalogs: async () => ({ communities: [], provinces: [] }),
            signUpClient: async () => ({ message: 'ok', redirectTo: '/login' }),
            signUpShelter: async () => ({ message: 'ok', redirectTo: '/login' }),
            normalizeText: (value: string) => value.trim(),
            formatAuthError: () => 'error',
          },
        },
        {
          provide: Router,
          useValue: {
            navigateByUrl: async () => true,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SignupPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
