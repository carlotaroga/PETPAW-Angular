// Importa utilidades reactivas de Angular para construir el componente con estado basado en signals.
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
// Importa Location para volver a la vista anterior usando el historial del navegador.
import { Location } from '@angular/common';
// Importa utilidades de formulario reactivo para gestionar el modal de adopcion.
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
// Importa ActivatedRoute para leer el id de la ruta e importa RouterLink para los enlaces declarativos.
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdoptionService } from '../../adoption.service';
import { AuthService } from '../../auth.service';
import { FavoritesService } from '../../favorites.service';
// Importa el servicio que habla con Supabase para cargar la mascota seleccionada.
import { SupabaseService } from '../../supabase.service';
// Importa la interfaz tipada de mascota para que el estado tenga tipado estricto.
import { Pet } from '../../interfaces/pet.interface';

// Convierte el parámetro de ruta a un id válido de mascota o devuelve null si no sirve.
function toPetId(value: string | null): number | null {
  // Convierte el valor textual recibido desde la URL a número.
  const parsedValue = Number(value);
  // Devuelve el número solo si es un entero positivo; si no, devuelve null.
  return Number.isInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

// Declara el componente standalone de la ficha detalle de una mascota.
@Component({
  // Define el selector del componente por si se usa dentro de otra plantilla.
  selector: 'app-info-card-page',
  // Declara las dependencias standalone que necesita la plantilla.
  imports: [ReactiveFormsModule, RouterLink],
  // Indica el archivo HTML asociado a este componente.
  templateUrl: './info-card.html',
  // Indica el archivo de estilos SCSS asociado a este componente.
  styleUrl: './info-card.scss',
  // Activa OnPush para reducir renderizados y mantener una detección de cambios predecible.
  changeDetection: ChangeDetectionStrategy.OnPush,
})
// Exporta la clase principal de la página detalle.
export class InfoCardPage {
  // Inyecta la ruta activa para leer el parámetro id de la mascota.
  private readonly route = inject(ActivatedRoute);
  // Inyecta Location para poder volver a la página anterior.
  private readonly location = inject(Location);
  // Inyecta Router para redirigir al login cuando el usuario intenta guardar un favorito sin sesion.
  private readonly router = inject(Router);
  // Inyecta el servicio de autenticacion para consultar si hay sesion abierta.
  private readonly authService = inject(AuthService);
  // Inyecta el servicio que crea solicitudes de adopcion y llama a la edge function de Resend.
  private readonly adoptionService = inject(AdoptionService);
  // Inyecta el servicio de Supabase para cargar los datos de la mascota.
  private readonly supabaseService = inject(SupabaseService);
  // Inyecta el servicio de favoritos para consultar y actualizar el estado del corazon.
  private readonly favoritesService = inject(FavoritesService);

  // Guarda la mascota cargada; comienza en null mientras todavía no hay datos.
  readonly pet = signal<Pet | null>(null);
  // Guarda si la pantalla se encuentra en estado de carga.
  readonly isLoading = signal(true);
  // Guarda un posible mensaje de error visible para el usuario.
  readonly errorMessage = signal('');
  // Guarda el índice de la imagen activa del slider.
  readonly activeImageIndex = signal(0);
  // Controla si el modal de adopcion esta visible.
  readonly isAdoptionModalOpen = signal(false);
  // Guarda el estado de envio del formulario de adopcion.
  readonly isSubmittingAdoption = signal(false);
  // Guarda el mensaje de estado visible dentro del modal.
  readonly adoptionFeedback = signal('');
  // Indica si el mensaje del modal representa un error.
  readonly isAdoptionFeedbackError = signal(false);
  // Guarda un aviso visible cuando se intenta adoptar sin haber iniciado sesion.
  readonly guestAdoptionNotice = signal('');
  // Formulario reactivo del modal con un unico campo de texto.
  readonly adoptionForm = new FormGroup({
    message: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  // Calcula la galería de imágenes a partir de la mascota cargada.
  readonly imageGallery = computed(() => this.pet()?.images ?? []);
  // Calcula si hay más de una imagen para decidir si se muestran los controles del slider.
  readonly hasMultipleImages = computed(() => this.imageGallery().length > 1);
  // Calcula la URL de la imagen activa o una imagen por defecto si no hay ninguna.
  readonly activeImage = computed(
    () => this.imageGallery()[this.activeImageIndex()]?.image_url || '/logo.png'
  );
  // Calcula si la mascota está adoptada en base a su estado.
  readonly isAdopted = computed(
    () => this.pet()?.status?.name?.trim().toLocaleLowerCase('es') === 'adoptado'
  );
  // Calcula la etiqueta de sexo legible a partir del booleano guardado en la mascota.
  readonly sexLabel = computed(() => {
    // Lee el sexo actual de la mascota.
    const sex = this.pet()?.sex;
    // Devuelve Macho cuando el valor es true.
    if (sex === true) {
      return 'Macho';
    }
    // Devuelve Hembra cuando el valor es false.
    if (sex === false) {
      return 'Hembra';
    }
    // Devuelve un texto neutro si no hay sexo informado.
    return 'No indicado';
  });
  // Calcula la edad legible con un fallback si no está informada.
  readonly ageLabel = computed(() => {
    // Lee la edad actual de la mascota.
    const age = this.pet()?.age;
    // Devuelve la edad formateada si es numérica; si no, usa un fallback.
    return Number.isFinite(age) ? `${age} años` : 'Edad no indicada';
  });
  // Calcula el texto de estado visible en la ficha.
  readonly statusLabel = computed(() => this.pet()?.status?.name || 'Disponible');
  // Calcula si la mascota actual ya esta guardada en favoritos.
  readonly isFavorite = computed(() => {
    const petId = this.pet()?.id;

    return typeof petId === 'number' && this.favoritesService.favoriteIds().has(petId);
  });
  // Calcula si el boton de favoritos esta procesando una operacion para esta mascota.
  readonly isFavoritePending = computed(() => {
    const petId = this.pet()?.id;

    return typeof petId === 'number' && this.favoritesService.pendingPetIds().has(petId);
  });
  // Calcula la etiqueta accesible del boton de favoritos.
  readonly favoriteButtonLabel = computed(() =>
    this.isFavorite() ? 'Quitar de favoritos' : 'Anadir a favoritos'
  );
  // Calcula el texto base que se precarga en el formulario de adopcion.
  readonly adoptionMessageTemplate = computed(() => {
    const currentPet = this.pet();

    return currentPet ? `Hola! Estoy interesad@ en ${currentPet.name}` : 'Hola!';
  });
  // Calcula la ubicación textual de la protectora uniendo dirección, provincia y comunidad.
  readonly shelterLocation = computed(() => {
    // Lee la protectora asociada a la mascota.
    const shelter = this.pet()?.shelters;
    // Si no existe protectora, devuelve una cadena vacía.
    if (!shelter) {
      return '';
    }
    // Une las partes disponibles de la ubicación en una sola cadena legible.
    return [shelter.address, shelter.provinces?.name, shelter.autonomous_communities?.name]
      .filter(Boolean)
      .join(', ');
  });

  // Constructor del componente.
  constructor() {
    // Crea un efecto reactivo que se encarga de cargar la mascota al entrar en la ruta.
    effect(() => {
      // Lee el parámetro id desde la ruta y lo normaliza.
      const petId = toPetId(this.route.snapshot.paramMap.get('id'));
      // Si el id no es válido, muestra un error y termina.
      if (petId === null) {
        // Marca que la carga ha terminado.
        this.isLoading.set(false);
        // Guarda el mensaje de error visible para el usuario.
        this.errorMessage.set('La mascota solicitada no es valida.');
        // Sale del efecto sin intentar cargar datos.
        return;
      }
      // Lanza la carga asíncrona de la mascota sin bloquear el constructor.
      void this.loadPet(petId);
    });
  }

  // Vuelve a la pantalla anterior del historial del navegador.
  goBack(): void {
    // Ejecuta la navegación hacia atrás.
    this.location.back();
  }

  // Muestra la imagen anterior del slider.
  showPreviousImage(): void {
    // Calcula el número total de imágenes disponibles.
    const totalImages = this.imageGallery().length;
    // Si no hay suficientes imágenes para deslizar, sale del método.
    if (totalImages < 2) {
      return;
    }
    // Actualiza el índice retrocediendo una posición con comportamiento circular.
    this.activeImageIndex.update((currentIndex) => (currentIndex - 1 + totalImages) % totalImages);
  }

  // Muestra la siguiente imagen del slider.
  showNextImage(): void {
    // Calcula el número total de imágenes disponibles.
    const totalImages = this.imageGallery().length;
    // Si no hay suficientes imágenes para deslizar, sale del método.
    if (totalImages < 2) {
      return;
    }
    // Actualiza el índice avanzando una posición con comportamiento circular.
    this.activeImageIndex.update((currentIndex) => (currentIndex + 1) % totalImages);
  }

  // Permite seleccionar directamente una imagen concreta desde los puntos del slider.
  setActiveImage(index: number): void {
    // Fija el índice de imagen activa al valor recibido.
    this.activeImageIndex.set(index);
  }

  // Abre el modal de adopcion y precarga el texto base del mensaje.
  async openAdoptionModal(): Promise<void> {
    // Si la mascota ya esta adoptada, no permite continuar.
    if (this.isAdopted()) {
      return;
    }

    // Comprueba si hay una sesion activa antes de abrir el modal.
    const currentUser = this.authService.currentUser();
    // Si no hay usuario autenticado, muestra un aviso sin sacar al usuario de la ficha.
    if (!currentUser) {
      this.guestAdoptionNotice.set('Necesitas iniciar sesión para enviar una solicitud de adopción.');
      return;
    }

    // Limpia cualquier aviso previo para no mezclar estados.
    this.guestAdoptionNotice.set('');
    // Prepara el formulario con un mensaje inicial editable.
    this.adoptionForm.controls.message.setValue(this.adoptionMessageTemplate());
    // Limpia estados previos del modal.
    this.adoptionFeedback.set('');
    this.isAdoptionFeedbackError.set(false);
    // Abre el modal.
    this.isAdoptionModalOpen.set(true);
  }

  // Cierra el modal y limpia su estado temporal.
  closeAdoptionModal(): void {
    // Oculta el modal.
    this.isAdoptionModalOpen.set(false);
    // Limpia el estado visual del formulario.
    this.adoptionFeedback.set('');
    this.isAdoptionFeedbackError.set(false);
  }

  // Envía la solicitud de adopcion a Supabase y deja que la edge function mande el email.
  async submitAdoptionRequest(): Promise<void> {
    // Lee la mascota actual para obtener el id.
    const currentPet = this.pet();

    // Si no hay mascota cargada, informa del error y termina.
    if (!currentPet) {
      this.adoptionFeedback.set('No se encontro la mascota seleccionada.');
      this.isAdoptionFeedbackError.set(true);
      return;
    }

    // Evita reenvios mientras una solicitud ya esta en curso.
    if (this.isSubmittingAdoption()) {
      return;
    }

    // Marca todos los controles para que Angular valide el formulario.
    this.adoptionForm.markAllAsTouched();

    // Si el textarea esta vacio, informa y termina.
    if (this.adoptionForm.invalid) {
      this.adoptionFeedback.set('Escribe un mensaje antes de enviar la solicitud.');
      this.isAdoptionFeedbackError.set(true);
      return;
    }

    // Activa el estado de envio.
    this.isSubmittingAdoption.set(true);
    // Muestra un estado informativo mientras se procesa la peticion.
    this.adoptionFeedback.set('Enviando solicitud...');
    this.isAdoptionFeedbackError.set(false);

    try {
      // Pide al servicio que cree la solicitud y llame a la funcion de Resend.
      await this.adoptionService.submitAdoptionRequest(
        currentPet.id,
        this.adoptionForm.controls.message.getRawValue()
      );

      // Muestra el mensaje de exito.
      this.adoptionFeedback.set('Solicitud enviada correctamente.');
      this.isAdoptionFeedbackError.set(false);

      // Cierra el modal tras un pequeno intervalo para que el usuario vea la confirmacion.
      window.setTimeout(() => {
        this.closeAdoptionModal();
      }, 1200);
    } catch (error) {
      // Registra el error tecnico para depuracion.
      console.error('[PETPAW] Error enviando solicitud de adopcion:', error);
      // Muestra un mensaje legible para el usuario.
      this.adoptionFeedback.set('Ha ocurrido un error al enviar la solicitud.');
      this.isAdoptionFeedbackError.set(true);
    } finally {
      // Libera el estado de envio.
      this.isSubmittingAdoption.set(false);
    }
  }

  // Guarda o elimina la mascota actual de favoritos.
  async toggleFavorite(): Promise<void> {
    // Lee la mascota actual para obtener su id.
    const currentPet = this.pet();
    // Si aun no hay mascota cargada, no hace nada.
    if (!currentPet) {
      return;
    }

    // Pide al servicio que cambie el estado del favorito.
    try {
      const result = await this.favoritesService.toggleFavorite(currentPet.id);
      // Si no hay sesion, redirige al login.
      if (result === 'unauthenticated') {
        await this.router.navigateByUrl('/login');
      }
    } catch (error) {
      // Registra el error tecnico si la operacion falla.
      console.error('[PETPAW] Error actualizando favorito desde la ficha:', error);
    }
  }

  // Carga la mascota seleccionada desde Supabase.
  private async loadPet(petId: number): Promise<void> {
    // Activa el estado de carga antes de empezar la petición.
    this.isLoading.set(true);
    // Limpia cualquier mensaje de error anterior.
    this.errorMessage.set('');
    // Reinicia el slider a la primera imagen.
    this.activeImageIndex.set(0);
    // Inicia el bloque que captura errores de la petición.
    try {
      // Pide al servicio la mascota concreta por id.
      const pet = await this.supabaseService.getPetById(petId);
      // Si no existe la mascota, guarda un error y limpia el estado.
      if (!pet) {
        // Guarda el mensaje de que la mascota no existe.
        this.errorMessage.set('No hemos encontrado esa mascota.');
        // Limpia la mascota actual por seguridad.
        this.pet.set(null);
        // Sale del método sin continuar.
        return;
      }
      // Si la petición devuelve mascota, la guarda en el estado reactivo.
      this.pet.set(pet);
    } catch (error) {
      // Registra el error técnico en consola para depuración.
      console.error('[PETPAW] Error cargando la ficha de mascota:', error);
      // Muestra un mensaje de error amigable para el usuario.
      this.errorMessage.set('No hemos podido cargar la ficha de la mascota.');
      // Limpia la mascota actual en caso de error.
      this.pet.set(null);
    } finally {
      // Marca el final de la carga tanto si la petición fue bien como si falló.
      this.isLoading.set(false);
    }
  }
}
