// Importa las primitivas reactivas de Angular que usamos para gestionar estado y cálculos derivados.
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
// Convierte un observable en signal para conectar el formulario reactivo con el sistema de signals.
import { toSignal } from '@angular/core/rxjs-interop';
// Importa el formulario reactivo y sus controles tipados.
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
// startWith permite emitir el valor inicial del formulario antes del primer cambio del usuario.
import { startWith } from 'rxjs';
// Servicio que se encarga de pedir a Supabase las mascotas y los catálogos auxiliares.
import { SupabaseService } from '../../supabase.service';
// Tipos específicos del formulario de filtros.
import {
  PetAgeRange,
  PetFiltersForm,
  PetFiltersFormValue,
  PetGenderFilter,
  SelectOption,
} from '../../interfaces/pet-filters.interface';
// Tipos de datos que llegan desde Supabase.
import { AutonomousCommunity, Pet, Province } from '../../interfaces/pet.interface';
// Componente visual que pinta cada tarjeta de mascota.
import { Card } from './components/card/card';

// Normaliza textos para poder comparar valores como razas sin que afecten mayúsculas o tildes.
function normalizeText(value: string | null | undefined): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLocaleLowerCase('es');
}

// Convierte el valor de un select a número cuando es válido; si el usuario no eligió nada devuelve null.
function toOptionalNumber(value: string): number | null {
  const parsedValue = Number(value);

  return Number.isInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

// Comprueba si la edad de una mascota entra dentro del rango seleccionado en el filtro.
function matchesAgeRange(age: number | null, ageRange: PetAgeRange): boolean {
  if (!ageRange) {
    return true;
  }

  if (age === null || !Number.isFinite(age)) {
    return false;
  }

  if (ageRange === '0-3') {
    return age >= 0 && age <= 3;
  }

  if (ageRange === '4-7') {
    return age >= 4 && age <= 7;
  }

  return ageRange !== '8+' || age >= 8;
}

// Genera las opciones del filtro de raza a partir de las mascotas disponibles.
// No vienen de una tabla separada: salen del campo breed de cada mascota.
function getBreedOptions(pets: Pet[]): SelectOption[] {
  const uniqueBreeds = new Map<string, string>();

  pets.forEach((pet) => {
    const breed = String(pet.breed ?? '').trim();

    if (!breed) {
      return;
    }

    const normalizedBreed = normalizeText(breed);

    if (!uniqueBreeds.has(normalizedBreed)) {
      uniqueBreeds.set(normalizedBreed, breed);
    }
  });

  return [...uniqueBreeds.values()]
    .sort((firstBreed, secondBreed) => firstBreed.localeCompare(secondBreed, 'es'))
    .map((breed) => ({ value: breed, label: breed }));
}

// Esta función concentra toda la lógica de filtrado.
// Recibe una mascota concreta y decide si debe mostrarse o no con los filtros activos.
function matchesFilters(
  pet: Pet,
  filters: PetFiltersFormValue,
  options: { ignoreBreed?: boolean } = {}
): boolean {
  // Los selects guardan strings, así que primero los convertimos a número para compararlos con los ids de la BBDD.
  const communityId = toOptionalNumber(filters.communityId);
  const provinceId = toOptionalNumber(filters.provinceId);
  const speciesId = toOptionalNumber(filters.speciesId);
  const sizeId = toOptionalNumber(filters.sizeId);
  // La raza se normaliza para comparar sin depender de tildes o mayúsculas.
  const normalizedBreed = normalizeText(filters.breed);

  // Ubicación: la comunidad y la provincia salen de la protectora asociada a la mascota.
  if (communityId && pet.shelters?.community_id !== communityId) {
    return false;
  }

  if (provinceId && pet.shelters?.province_id !== provinceId) {
    return false;
  }

  // Especie y tamaño comparan contra ids que vienen directamente en pets.
  if (speciesId && pet.species_id !== speciesId) {
    return false;
  }

  if (sizeId && pet.size_id !== sizeId) {
    return false;
  }

  // La raza se puede ignorar temporalmente cuando queremos recalcular las razas disponibles sin autoexcluirse.
  if (!options.ignoreBreed && normalizedBreed && normalizeText(pet.breed) !== normalizedBreed) {
    return false;
  }

  // Género: en la tabla actual true representa macho y false representa hembra.
  if (filters.gender === 'macho' && pet.sex !== true) {
    return false;
  }

  if (filters.gender === 'hembra' && pet.sex !== false) {
    return false;
  }

  return matchesAgeRange(pet.age, filters.ageRange);
}

@Component({
  // Selector de la página de adopción.
  selector: 'app-adopt',
  // El template usa formulario reactivo y las cards del catálogo.
  imports: [ReactiveFormsModule, Card],
  templateUrl: './adopt.html',
  styleUrl: './adopt.scss',
  // OnPush encaja muy bien con signals porque los cambios de estado son explícitos y predecibles.
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Adopt {
  // inject() obtiene una instancia del servicio sin usar constructor injection. (instanciar el crear copias de la base (como un template))
  private readonly supabaseService = inject(SupabaseService);
  // Objeto base para garantizar que siempre tenemos todas las claves del formulario aunque valueChanges llegue parcial.
  private readonly defaultFilters: PetFiltersFormValue = {
    communityId: '',
    provinceId: '',
    speciesId: '',
    breed: '',
    gender: '',
    ageRange: '',
    sizeId: '',
  };

  // Formulario reactivo de filtros.
  // Cada control representa un select del banner de adopción.
  readonly filterForm = new FormGroup<PetFiltersForm>({
    communityId: new FormControl('', { nonNullable: true }),
    provinceId: new FormControl('', { nonNullable: true }),
    speciesId: new FormControl('', { nonNullable: true }),
    breed: new FormControl('', { nonNullable: true }),
    gender: new FormControl<PetGenderFilter>('', { nonNullable: true }),
    ageRange: new FormControl<PetAgeRange>('', { nonNullable: true }),
    sizeId: new FormControl('', { nonNullable: true }),
  });

  // allPets guarda el catálogo completo recibido desde Supabase.
  // A partir de esta señal derivamos todo: filtros, resultados y opciones dinámicas.
  readonly allPets = signal<Pet[]>([]);
  // Catálogo de comunidades recibido desde Supabase.
  readonly communities = signal<AutonomousCommunity[]>([]);
  // Catálogo de provincias recibido desde Supabase.
  readonly provinces = signal<Province[]>([]);
  // Opciones ya preparadas para los selects de especie y tamaño.
  readonly speciesOptions = signal<SelectOption[]>([]);
  readonly sizeOptions = signal<SelectOption[]>([]);
  // Estados de UI para mostrar carga y errores en la plantilla.
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  // valueChanges es un observable del formulario.
  // Lo convertimos a signal para que el resto del componente pueda reaccionar con computed() y effect().
  private readonly rawFilterValues = toSignal(
    this.filterForm.valueChanges.pipe(startWith(this.filterForm.getRawValue())),
    { requireSync: true }
  );

  // filterValues es la versión "segura" del estado del formulario:
  // mezcla el valor actual del form con el objeto base para que ninguna propiedad quede undefined.
  readonly filterValues = computed<PetFiltersFormValue>(() => ({
    ...this.defaultFilters,
    ...this.rawFilterValues(),
  }));

  // Indica si hay comunidad seleccionada; se usa para decidir si se debe mostrar el filtro de provincia.
  readonly hasSelectedCommunity = computed(
    () => toOptionalNumber(this.filterValues().communityId) !== null
  );

  // Genera las comunidades realmente útiles para el catálogo actual.
  // Aunque en la tabla existan más comunidades, aquí solo mostramos las que tienen mascotas asociadas.
  readonly availableCommunityOptions = computed(() => {
    const usedCommunityIds = new Set(
      this.allPets()
        .map((pet) => pet.shelters?.community_id)
        .filter((communityId): communityId is number => Number.isInteger(communityId))
    );

    return this.communities()
      .filter((community) => usedCommunityIds.has(community.id))
      .map((community) => ({ value: String(community.id), label: community.name }));
  });

  // Genera las provincias visibles en función de la comunidad elegida.
  // Si no hay comunidad seleccionada, no muestra ninguna provincia.
  readonly availableProvinceOptions = computed(() => {
    const selectedCommunityId = toOptionalNumber(this.filterValues().communityId);

    if (!selectedCommunityId) {
      return [];
    }

    const usedProvinceIds = new Set(
      this.allPets()
        .map((pet) => pet.shelters?.province_id)
        .filter((provinceId): provinceId is number => Number.isInteger(provinceId))
    );

    return this.provinces()
      .filter((province) => usedProvinceIds.has(province.id))
      .filter((province) => province.community_id === selectedCommunityId)
      .map((province) => ({ value: String(province.id), label: province.name }));
  });

  // Genera las razas disponibles usando el catálogo ya filtrado por el resto de selects.
  // Así, cuando eliges comunidad, especie o tamaño, el filtro de raza se adapta automáticamente.
  readonly availableBreedOptions = computed(() =>
    getBreedOptions(
      this.allPets().filter((pet) => matchesFilters(pet, this.filterValues(), { ignoreBreed: true }))
    )
  );

  // filteredPets es el resultado final que se pinta en el HTML.
  // Cada vez que cambia allPets o cualquier filtro del formulario, este computed se recalcula.
  readonly filteredPets = computed(() =>
    this.allPets().filter((pet) => matchesFilters(pet, this.filterValues()))
  );

  // Texto auxiliar que muestra cuántas mascotas cumplen los filtros actuales.
  readonly resultSummary = computed(() => {
    if (this.isLoading()) {
      return 'Cargando mascotas...';
    }

    const totalResults = this.filteredPets().length;

    if (totalResults === 1) {
      return '1 mascota encontrada';
    }

    return `${totalResults} mascotas encontradas`;
  });

  constructor() {
    // Este effect vigila el filtro de provincia.
    // Si el usuario cambia de comunidad y la provincia ya no pertenece a esa comunidad, se limpia automáticamente.
    effect(() => {
      const currentProvinceId = this.filterForm.controls.provinceId.value;
      const availableProvinceIds = new Set(
        this.availableProvinceOptions().map((province) => province.value)
      );

      if (currentProvinceId && !availableProvinceIds.has(currentProvinceId)) {
        this.filterForm.controls.provinceId.setValue('');
      }
    });

    // Este effect hace lo mismo con la raza:
    // si un cambio en otros filtros deja la raza actual fuera del catálogo visible, se resetea.
    effect(() => {
      const currentBreed = this.filterForm.controls.breed.value;
      const availableBreeds = new Set(this.availableBreedOptions().map((breed) => breed.value));

      if (currentBreed && !availableBreeds.has(currentBreed)) {
        this.filterForm.controls.breed.setValue('');
      }
    });

    // Al crear la página, cargamos los datos iniciales desde Supabase.
    void this.loadCatalogData();
  }

  // Pide a Supabase toda la información necesaria para la pantalla de adopción.
  // El servicio devuelve:
  // - pets: catálogo completo de mascotas
  // - communities y provinces: para construir filtros de ubicación
  // - species y sizes: para construir filtros de especie y tamaño
  private async loadCatalogData(): Promise<void> {
    // Activa el estado de carga para la UI.
    this.isLoading.set(true);
    // Limpia cualquier error previo.
    this.errorMessage.set('');

    try {
      // Hace una sola llamada de catálogo al servicio.
      const catalogData = await this.supabaseService.getAdoptCatalogData();

      // Guarda el catálogo completo de mascotas. Esta es la fuente principal desde la que luego filtramos y pintamos.
      this.allPets.set(catalogData.pets);
      // Guarda comunidades y provincias para generar opciones dinámicas de ubicación.
      this.communities.set(catalogData.communities);
      this.provinces.set(catalogData.provinces);
      // Convierte la respuesta de species en opciones listas para usar en el select.
      this.speciesOptions.set(
        catalogData.species.map((species) => ({
          value: String(species.id),
          label: species.name ?? 'Especie',
        }))
      );
      // Convierte la respuesta de sizes en opciones listas para usar en el select.
      this.sizeOptions.set(
        catalogData.sizes.map((size) => ({
          value: String(size.id),
          label: size.name ?? 'Tamano',
        }))
      );
    } catch (error) {
      // Si falla la carga, se deja trazabilidad técnica en consola.
      console.error('[PETPAW] Error cargando el catalogo de adopcion:', error);
      // Y se guarda un mensaje amigable para mostrarlo en pantalla.
      this.errorMessage.set('No hemos podido cargar las mascotas ahora mismo.');
    } finally {
      // Termina el estado de carga tanto si la petición fue bien como si falló.
      this.isLoading.set(false);
    }
  }
}
