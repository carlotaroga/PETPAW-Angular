import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../auth.service';
import { Button } from '../button/button';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive, Button],
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'handleDocumentClick($event)',
    '(document:keydown.escape)': 'handleEscapeKey()',
  },
})
export class Navbar {
  private readonly authService = inject(AuthService);
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);

  readonly isOpen = signal(false);
  readonly isProfileMenuOpen = signal(false);
  readonly isAccountModalOpen = signal(false);
  readonly currentUser = this.authService.currentUser;
  readonly isAuthReady = this.authService.isAuthReady;
  readonly isAuthenticated = this.authService.isAuthenticated;
  readonly displayName = computed(() => {
    const user = this.currentUser();

    if (!user) {
      return 'Usuario';
    }

    return user.name || user.email.split('@')[0] || 'Usuario';
  });
  readonly fullName = computed(() => {
    const user = this.currentUser();

    if (!user) {
      return '';
    }

    return `${user.name} ${user.surnames}`.trim() || user.email;
  });
  readonly initials = computed(() => {
    const user = this.currentUser();

    if (!user) {
      return 'PP';
    }

    const firstInitial = user.name.charAt(0).toUpperCase();
    const secondInitial = user.surnames.charAt(0).toUpperCase();
    const combinedInitials = `${firstInitial}${secondInitial}`.trim();

    return combinedInitials || user.email.slice(0, 2).toUpperCase() || 'PP';
  });
  readonly roleLabel = computed(() =>
    this.currentUser()?.role === 'shelter' ? 'Protectora' : 'Usuario'
  );

  toggleMenu(): void {
    this.isOpen.update((currentValue) => !currentValue);
  }

  closeMenu(): void {
    this.isOpen.set(false);
    this.closeProfileMenu();
  }

  toggleProfileMenu(event: Event): void {
    event.stopPropagation();
    this.isProfileMenuOpen.update((currentValue) => !currentValue);
  }

  closeProfileMenu(): void {
    this.isProfileMenuOpen.set(false);
  }

  openAccountModal(): void {
    this.closeProfileMenu();
    this.closeMenu();
    this.isAccountModalOpen.set(true);
  }

  closeAccountModal(): void {
    this.isAccountModalOpen.set(false);
  }

  async signOut(): Promise<void> {
    try {
      await this.authService.signOut();
      this.closeMenu();
      this.closeAccountModal();
      await this.router.navigateByUrl('/');
    } catch (error) {
      console.error('[PETPAW] Error al cerrar sesion:', error);
    }
  }

  handleDocumentClick(event: Event): void {
    if (!this.isProfileMenuOpen()) {
      return;
    }

    if (!(event.target instanceof Node)) {
      return;
    }

    if (!this.hostElement.nativeElement.contains(event.target)) {
      this.closeProfileMenu();
    }
  }

  handleEscapeKey(): void {
    this.closeMenu();
    this.closeProfileMenu();
    this.closeAccountModal();
  }
}
