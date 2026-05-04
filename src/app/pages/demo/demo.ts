import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, viewChild } from '@angular/core';
import { Button } from '../../components/button/button';

@Component({
  selector: 'app-demo',
  imports: [Button],
  templateUrl: './demo.html',
  styleUrls: ['./demo.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Demo {
  private readonly adoptionVideo = viewChild<ElementRef<HTMLVideoElement>>('adoptionVideo');

  public constructor() {
    afterNextRender(() => {
      this.startAdoptionVideo();
    });
  }

  private startAdoptionVideo(): void {
    const videoElement = this.adoptionVideo()?.nativeElement;

    if (!videoElement) {
      return;
    }

    videoElement.muted = true;

    if (videoElement.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      void videoElement.play().catch(() => undefined);
      return;
    }

    const handleCanPlay = () => {
      void videoElement.play().catch(() => undefined);
    };

    videoElement.addEventListener('canplay', handleCanPlay, { once: true });
    videoElement.load();
  }
}
