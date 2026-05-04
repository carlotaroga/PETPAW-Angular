import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Pet } from '../../../../interfaces/pet.interface';

@Component({
  selector: 'app-card',
  imports: [RouterLink],
  templateUrl: './card.html',
  styleUrl: './card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Card {
  readonly pet = input.required<Pet>();
  readonly imageUrl = computed(() => this.pet().images[0]?.image_url || '/logo.png');
  readonly statusName = computed(() => this.pet().status?.name || 'Disponible');
  readonly isAdopted = computed(
    () => this.statusName().trim().toLocaleLowerCase('es') === 'adoptado'
  );
  readonly ageLabel = computed(() => {
    const age = this.pet().age;

    return Number.isFinite(age) ? `${age} años` : 'Edad no disponible';
  });
}
