import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../auth.service';

@Component({
  selector: 'app-profile-page',
  imports: [RouterLink],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage {
  private readonly authService = inject(AuthService);

  readonly currentUser = this.authService.currentUser;
  readonly isAuthReady = this.authService.isAuthReady;
  readonly fullName = computed(() => {
    const user = this.currentUser();

    if (!user) {
      return '';
    }

    return `${user.name} ${user.surnames}`.trim() || user.email;
  });

  readonly roleLabel = computed(() => {
    const user = this.currentUser();

    if (!user) {
      return '';
    }

    return user.role === 'shelter' ? 'Protectora' : 'Usuario';
  });
}
