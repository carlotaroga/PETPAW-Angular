import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { provideRouter } from '@angular/router';
import { AdoptionService } from '../../adoption.service';
import { AuthService } from '../../auth.service';
import { FavoritesService } from '../../favorites.service';
import { InfoCardPage } from './info-card';
import { SupabaseService } from '../../supabase.service';

describe('InfoCardPage', () => {
  let component: InfoCardPage;
  let fixture: ComponentFixture<InfoCardPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InfoCardPage],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: '1' }),
            },
          },
        },
        {
          provide: SupabaseService,
          useValue: {
            getPetById: async () => null,
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: () => null,
          },
        },
        {
          provide: FavoritesService,
          useValue: {
            favoriteIds: () => new Set<number>(),
            pendingPetIds: () => new Set<number>(),
            toggleFavorite: async () => null,
          },
        },
        {
          provide: AdoptionService,
          useValue: {
            submitAdoptionRequest: async () => undefined,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InfoCardPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
