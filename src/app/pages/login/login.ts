import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../auth.service';
import { AuthFeedback, LoginForm } from '../../interfaces/auth.interface';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink, NgOptimizedImage],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly loginForm = new FormGroup<LoginForm>({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly feedback = signal<AuthFeedback | null>(null);

  togglePasswordVisibility(): void {
    this.showPassword.update((currentValue) => !currentValue);
  }

  async submit(): Promise<void> {
    this.feedback.set(null);

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.feedback.set({
        text: 'Completa email y contraseña.',
        type: 'error',
      });
      return;
    }

    const { email, password } = this.loginForm.getRawValue();
    this.isSubmitting.set(true);

    try {
      await this.authService.signIn(
        this.authService.normalizeText(email),
        password
      );

      this.feedback.set({
        text: 'Sesión iniciada correctamente. Redirigiendo...',
        type: 'success',
      });

      await this.router.navigateByUrl(this.authService.getPostAuthRedirectUrl());
    } catch (error) {
      this.feedback.set({
        text: this.authService.formatAuthError(error),
        type: 'error',
      });
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
