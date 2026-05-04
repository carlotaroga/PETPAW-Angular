import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { startWith } from 'rxjs';
import { AuthService } from '../../auth.service';
import {
  AuthFeedback,
  SignupForm,
  SignupFormValue,
} from '../../interfaces/auth.interface';
import { AutonomousCommunity, Province } from '../../interfaces/pet.interface';

function toOptionalNumber(value: string): number | null {
  const parsedValue = Number(value);

  return Number.isInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

@Component({
  selector: 'app-signup-page',
  imports: [ReactiveFormsModule, RouterLink, NgOptimizedImage],
  templateUrl: './signup.html',
  styleUrl: './signup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignupPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly defaultFormValue: SignupFormValue = {
    accountType: 'client',
    name: '',
    surnames: '',
    email: '',
    phone: '',
    address: '',
    communityId: '',
    provinceId: '',
    password: '',
    acceptedTerms: false,
  };

  readonly signupForm = new FormGroup<SignupForm>({
    accountType: new FormControl('client', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    surnames: new FormControl('', { nonNullable: true }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    address: new FormControl('', { nonNullable: true }),
    communityId: new FormControl('', { nonNullable: true }),
    provinceId: new FormControl('', { nonNullable: true }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(6)],
    }),
    acceptedTerms: new FormControl(false, {
      nonNullable: true,
      validators: [Validators.requiredTrue],
    }),
  });

  readonly communities = signal<AutonomousCommunity[]>([]);
  readonly provinces = signal<Province[]>([]);
  readonly isSubmitting = signal(false);
  readonly isLoadingCatalogs = signal(true);
  readonly showPassword = signal(false);
  readonly feedback = signal<AuthFeedback | null>(null);

  private readonly rawFormValue = toSignal(
    this.signupForm.valueChanges.pipe(startWith(this.signupForm.getRawValue())),
    { requireSync: true }
  );

  readonly formValue = computed<SignupFormValue>(() => ({
    ...this.defaultFormValue,
    ...this.rawFormValue(),
  }));

  readonly isShelterMode = computed(() => this.formValue().accountType === 'shelter');
  readonly selectedCommunityId = computed(() => toOptionalNumber(this.formValue().communityId));
  readonly availableProvinceOptions = computed(() => {
    const selectedCommunityId = this.selectedCommunityId();

    if (!selectedCommunityId) {
      return [];
    }

    return this.provinces().filter(
      (province) => province.community_id === selectedCommunityId
    );
  });

  readonly nameLabel = computed(() =>
    this.isShelterMode() ? 'Nombre de la protectora' : 'Nombre'
  );

  constructor() {
    effect(() => {
      const currentProvinceId = this.signupForm.controls.provinceId.value;
      const availableProvinceIds = new Set(
        this.availableProvinceOptions().map((province) => String(province.id))
      );

      if (currentProvinceId && !availableProvinceIds.has(currentProvinceId)) {
        this.signupForm.controls.provinceId.setValue('');
      }
    });

    effect(() => {
      if (!this.isShelterMode()) {
        this.signupForm.controls.address.setValue('');
        this.signupForm.controls.communityId.setValue('');
        this.signupForm.controls.provinceId.setValue('');
      }
    });

    void this.loadLocationCatalogs();
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((currentValue) => !currentValue);
  }

  async submit(): Promise<void> {
    this.feedback.set(null);

    if (this.signupForm.invalid) {
      this.signupForm.markAllAsTouched();
      this.feedback.set({
        text: 'Completa todos los campos obligatorios.',
        type: 'error',
      });
      return;
    }

    const formValue = this.formValue();

    if (!this.isShelterMode() && !this.authService.normalizeText(formValue.surnames)) {
      this.feedback.set({
        text: 'Completa tus apellidos.',
        type: 'error',
      });
      return;
    }

    if (this.isShelterMode()) {
      const communityId = toOptionalNumber(formValue.communityId);
      const provinceId = toOptionalNumber(formValue.provinceId);

      if (!this.authService.normalizeText(formValue.address) || !communityId || !provinceId) {
        this.feedback.set({
          text: 'Completa todos los datos de la protectora.',
          type: 'error',
        });
        return;
      }
    }

    this.isSubmitting.set(true);

    try {
      const normalizedName = this.authService.normalizeText(formValue.name);
      const normalizedEmail = this.authService
        .normalizeText(formValue.email)
        .toLocaleLowerCase('es');
      const normalizedPhone = this.authService.normalizeText(formValue.phone);

      const result = this.isShelterMode()
        ? await this.authService.signUpShelter({
            name: normalizedName,
            email: normalizedEmail,
            phone: normalizedPhone,
            address: this.authService.normalizeText(formValue.address),
            communityId: Number(formValue.communityId),
            provinceId: Number(formValue.provinceId),
            password: formValue.password,
          })
        : await this.authService.signUpClient({
            name: normalizedName,
            surnames: this.authService.normalizeText(formValue.surnames),
            email: normalizedEmail,
            phone: normalizedPhone,
            password: formValue.password,
          });

      this.feedback.set({
        text: result.message,
        type: 'success',
      });

      await this.router.navigateByUrl(result.redirectTo);
    } catch (error) {
      this.feedback.set({
        text: this.authService.formatAuthError(error),
        type: 'error',
      });
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private async loadLocationCatalogs(): Promise<void> {
    this.isLoadingCatalogs.set(true);

    try {
      const catalogs = await this.authService.getLocationCatalogs();
      this.communities.set(catalogs.communities);
      this.provinces.set(catalogs.provinces);
    } catch (error) {
      console.error('[PETPAW] Error cargando comunidades y provincias:', error);
    } finally {
      this.isLoadingCatalogs.set(false);
    }
  }
}
