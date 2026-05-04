import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-button',
  imports: [RouterLink],
  templateUrl: './button.html',
  styleUrls: ['./button.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.button-host-block]': 'fullWidth()',
  },
})
export class Button {
  readonly label = input<string>();
  readonly variant = input<'primary' | 'outline'>();
  readonly route = input<string>();
  readonly fullWidth = input(false);
  readonly usesHref = computed(() => {
    const route = this.route();

    return !!route && /^(#|https?:\/\/|mailto:|tel:)/.test(route);
  });
}
