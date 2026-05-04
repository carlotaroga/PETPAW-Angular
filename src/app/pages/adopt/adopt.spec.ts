import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Adopt } from './adopt';
import { SupabaseService } from '../../supabase.service';

describe('Adopt', () => {
  let component: Adopt;
  let fixture: ComponentFixture<Adopt>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Adopt],
      providers: [
        {
          provide: SupabaseService,
          useValue: {
            getAdoptCatalogData: async () => ({
              pets: [],
              communities: [],
              provinces: [],
              species: [],
              sizes: [],
            }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Adopt);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
