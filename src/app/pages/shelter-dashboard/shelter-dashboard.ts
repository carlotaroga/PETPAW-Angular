import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../auth.service';
import { CurrentUserProfile } from '../../interfaces/auth.interface';
import {
  PendingShelterImage,
  ShelterDashboardCatalogs,
  ShelterPet,
  ShelterPetForm,
  ShelterPetImage,
  ShelterSummary,
} from '../../interfaces/shelter-dashboard.interface';
import { ShelterDashboardService } from '../../shelter-dashboard.service';

@Component({
  selector: 'app-shelter-dashboard-page',
  imports: [ReactiveFormsModule],
  templateUrl: './shelter-dashboard.html',
  styleUrl: './shelter-dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShelterDashboardPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly shelterDashboardService = inject(ShelterDashboardService);

  readonly currentUser = this.authService.currentUser;
  readonly isAuthReady = this.authService.isAuthReady;

  readonly shelter = signal<ShelterSummary | null>(null);
  readonly catalogs = signal<ShelterDashboardCatalogs>({
    sizes: [],
    statuses: [],
    species: [],
  });
  readonly pets = signal<ShelterPet[]>([]);
  readonly isLoading = signal(true);
  readonly dashboardFeedback = signal('');
  readonly dashboardFeedbackType = signal<'error' | 'success' | ''>('');
  readonly isModalOpen = signal(false);
  readonly isSaving = signal(false);
  readonly formFeedback = signal('');
  readonly formFeedbackType = signal<'error' | 'success' | ''>('');
  readonly editingPetId = signal<number | null>(null);
  readonly existingImages = signal<ShelterPetImage[]>([]);
  readonly removedImageIds = signal<number[]>([]);
  readonly pendingImages = signal<PendingShelterImage[]>([]);

  readonly petForm = new FormGroup<ShelterPetForm>({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    sex: new FormControl('', { nonNullable: true }),
    age: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    breed: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    sizeId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    statusId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    speciesId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(3000)] }),
  });

  readonly managerName = computed(() => this.formatFullName(this.currentUser()));
  readonly managerEmail = computed(() => this.currentUser()?.email || 'Sin email');
  readonly managerPhone = computed(
    () => this.currentUser()?.phone || this.shelter()?.phone || 'Sin teléfono'
  );
  readonly totalPets = computed(() => this.pets().length);
  readonly adoptedPets = computed(
    () =>
      this.pets().filter((pet) => pet.status?.name.trim().toLocaleLowerCase('es') === 'adoptado').length
  );
  readonly dashboardStateClass = computed(() =>
    this.dashboardFeedbackType() ? `dashboard-state is-${this.dashboardFeedbackType()}` : 'dashboard-state'
  );
  readonly formStateClass = computed(() =>
    this.formFeedbackType() ? `form-state is-${this.formFeedbackType()}` : 'form-state'
  );
  readonly petFormTitle = computed(() => (this.editingPetId() ? 'Editar mascota' : 'Nueva mascota'));
  readonly saveButtonLabel = computed(() => {
    if (this.isSaving()) {
      return this.editingPetId() ? 'Guardando...' : 'Creando...';
    }

    return this.editingPetId() ? 'Guardar cambios' : 'Guardar mascota';
  });
  readonly shelterMeta = computed(() => this.shelter()?.address || 'Sin ubicación registrada');
  readonly hasPets = computed(() => this.pets().length > 0);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.revokePendingPreviews();
    });

    void this.initializeDashboard();
  }

  async signOut(): Promise<void> {
    try {
      await this.authService.signOut();
      await this.router.navigateByUrl('/');
    } catch (error) {
      console.error('[PETPAW] Error cerrando sesión del dashboard shelter:', error);
      this.setDashboardFeedback('No se pudo cerrar sesión.', 'error');
    }
  }

  openFormForCreate(): void {
    this.resetForm();
    this.isModalOpen.set(true);
  }

  openFormForEdit(pet: ShelterPet): void {
    this.resetForm();
    this.editingPetId.set(pet.id);
    this.petForm.setValue({
      name: pet.name || '',
      sex: pet.sex === true ? 'male' : pet.sex === false ? 'female' : '',
      age: Number.isFinite(pet.age) ? String(pet.age) : '',
      breed: pet.breed || '',
      sizeId: pet.size_id ? String(pet.size_id) : '',
      statusId: pet.status_id ? String(pet.status_id) : '',
      speciesId: pet.species_id ? String(pet.species_id) : '',
      description: pet.description || '',
    });
    this.existingImages.set([...pet.pet_images]);
    this.isModalOpen.set(true);
  }

  closeForm(): void {
    this.isModalOpen.set(false);
    this.formFeedback.set('');
    this.formFeedbackType.set('');
  }

  handlePendingImages(event: Event): void {
    const inputElement = event.target as HTMLInputElement | null;
    const files = Array.from(inputElement?.files ?? []);

    if (files.length === 0) {
      return;
    }

    const nextImages = files.map((file, index) => ({
      key: `${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    this.pendingImages.update((currentImages) => [...currentImages, ...nextImages]);

    if (inputElement) {
      inputElement.value = '';
    }
  }

  removeExistingImage(imageId: number): void {
    this.removedImageIds.update((currentIds) => [...currentIds, imageId]);
    this.existingImages.update((currentImages) => currentImages.filter((image) => image.id !== imageId));
  }

  removePendingImage(imageKey: string): void {
    const imageToRemove = this.pendingImages().find((image) => image.key === imageKey);

    if (imageToRemove?.previewUrl) {
      URL.revokeObjectURL(imageToRemove.previewUrl);
    }

    this.pendingImages.update((currentImages) => currentImages.filter((image) => image.key !== imageKey));
  }

  async deletePet(pet: ShelterPet): Promise<void> {
    const currentUser = this.currentUser();

    if (!currentUser?.shelterId) {
      this.setDashboardFeedback('Tu cuenta no tiene una protectora asociada.', 'error');
      return;
    }

    const confirmed = window.confirm(
      `Vas a eliminar a ${pet.name || 'esta mascota'}. Esta acción no se puede deshacer.`
    );

    if (!confirmed) {
      return;
    }

    this.setDashboardFeedback('Eliminando mascota...', '');

    try {
      await this.shelterDashboardService.deletePet(currentUser, pet);
      await this.reloadPets(currentUser);
      this.setDashboardFeedback('Mascota eliminada correctamente.', 'success');
    } catch (error) {
      console.error('[PETPAW] Error eliminando mascota:', error);
      this.setDashboardFeedback('No se pudo eliminar la mascota.', 'error');
    }
  }

  async savePet(): Promise<void> {
    const currentUser = this.currentUser();

    if (!currentUser?.shelterId) {
      this.setFormFeedback('Tu cuenta no tiene una protectora asociada.', 'error');
      return;
    }

    if (this.isSaving()) {
      return;
    }

    this.petForm.markAllAsTouched();

    try {
      const payload = this.buildPetPayload(currentUser);

      this.isSaving.set(true);
      this.setFormFeedback('Guardando cambios...', '');

      await this.shelterDashboardService.savePet(
        currentUser,
        payload,
        this.editingPetId(),
        this.removedImageIds(),
        this.existingImages(),
        this.pendingImages()
      );

      await this.reloadPets(currentUser);
      this.setDashboardFeedback('Datos guardados correctamente.', 'success');
      this.setFormFeedback(
        this.editingPetId() ? 'Mascota actualizada correctamente.' : 'Mascota creada correctamente.',
        'success'
      );

      window.setTimeout(() => {
        this.closeForm();
        this.resetForm();
      }, 350);
    } catch (error) {
      console.error('[PETPAW] Error guardando mascota:', error);
      this.setFormFeedback(
        error instanceof Error ? error.message : 'No se pudo guardar la mascota.',
        'error'
      );
    } finally {
      this.isSaving.set(false);
    }
  }

  formatPetSex(sex: boolean | null): string {
    if (sex === true) {
      return 'Macho';
    }

    if (sex === false) {
      return 'Hembra';
    }

    return 'Sin sexo';
  }

  formatPetCreatedAt(dateValue: string): string {
    try {
      return new Date(dateValue).toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return 'Sin fecha';
    }
  }

  getStatusName(pet: ShelterPet): string {
    return pet.status?.name || 'Sin estado';
  }

  isIncompletePet(pet: ShelterPet): boolean {
    return !pet.name || !Number.isFinite(pet.age) || !pet.size_id || !pet.status_id || !pet.species_id;
  }

  private async initializeDashboard(): Promise<void> {
    this.isLoading.set(true);
    this.setDashboardFeedback('Cargando panel...', '');

    try {
      const currentUser = await this.waitForReadyUser();

      if (!currentUser) {
        return;
      }

      if (currentUser.role !== 'shelter' || !currentUser.shelterId) {
        this.setDashboardFeedback('Este panel solo está disponible para protectoras.', 'error');
        await this.router.navigateByUrl('/');
        return;
      }

      const dashboardData = await this.shelterDashboardService.getDashboardData(currentUser);
      this.shelter.set(dashboardData.shelter);
      this.catalogs.set(dashboardData.catalogs);
      this.pets.set(dashboardData.pets);
      this.setDashboardFeedback('', '');
    } catch (error) {
      console.error('[PETPAW] Error cargando panel shelter:', error);
      this.setDashboardFeedback(
        error instanceof Error ? error.message : 'No se pudo cargar el panel shelter.',
        'error'
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  private async waitForReadyUser(): Promise<CurrentUserProfile | null> {
    if (this.isAuthReady()) {
      return this.currentUser();
    }

    return new Promise((resolve) => {
      const intervalId = window.setInterval(() => {
        if (!this.isAuthReady()) {
          return;
        }

        window.clearInterval(intervalId);
        resolve(this.currentUser());
      }, 60);
    });
  }

  private async reloadPets(profile: CurrentUserProfile): Promise<void> {
    const dashboardData = await this.shelterDashboardService.getDashboardData(profile);
    this.shelter.set(dashboardData.shelter);
    this.catalogs.set(dashboardData.catalogs);
    this.pets.set(dashboardData.pets);
  }

  private buildPetPayload(currentUser: CurrentUserProfile) {
    const formValue = this.petForm.getRawValue();
    const age = Number(formValue.age);
    const sizeId = Number(formValue.sizeId);
    const statusId = Number(formValue.statusId);
    const speciesId = Number(formValue.speciesId);

    if (!formValue.name.trim()) {
      throw new Error('El nombre es obligatorio.');
    }

    if (!Number.isInteger(age) || age < 0) {
      throw new Error('La edad debe ser un número igual o mayor que 0.');
    }

    if (!Number.isInteger(sizeId) || sizeId <= 0) {
      throw new Error('Selecciona un tamaño.');
    }

    if (!Number.isInteger(statusId) || statusId <= 0) {
      throw new Error('Selecciona un estado.');
    }

    if (!Number.isInteger(speciesId) || speciesId <= 0) {
      throw new Error('Selecciona una especie.');
    }

    if (!currentUser.shelterId) {
      throw new Error('No se ha encontrado la protectora asociada.');
    }

    return {
      name: formValue.name.trim(),
      sex: formValue.sex === 'male' ? true : formValue.sex === 'female' ? false : null,
      age,
      breed: formValue.breed.trim() || null,
      description: formValue.description.trim() || null,
      size_id: sizeId,
      status_id: statusId,
      species_id: speciesId,
      shelter_id: currentUser.shelterId,
    };
  }

  private resetForm(): void {
    this.editingPetId.set(null);
    this.petForm.reset({
      name: '',
      sex: '',
      age: '',
      breed: '',
      sizeId: '',
      statusId: '',
      speciesId: '',
      description: '',
    });
    this.setFormFeedback('', '');
    this.removedImageIds.set([]);
    this.existingImages.set([]);
    this.revokePendingPreviews();
    this.pendingImages.set([]);
  }

  private revokePendingPreviews(): void {
    this.pendingImages().forEach((image) => {
      URL.revokeObjectURL(image.previewUrl);
    });
  }

  private formatFullName(profile: CurrentUserProfile | null): string {
    if (!profile) {
      return 'Cuenta shelter';
    }

    return `${profile.name} ${profile.surnames}`.trim() || 'Cuenta shelter';
  }

  private setDashboardFeedback(message: string, type: 'error' | 'success' | ''): void {
    this.dashboardFeedback.set(message);
    this.dashboardFeedbackType.set(type);
  }

  private setFormFeedback(message: string, type: 'error' | 'success' | ''): void {
    this.formFeedback.set(message);
    this.formFeedbackType.set(type);
  }
}
