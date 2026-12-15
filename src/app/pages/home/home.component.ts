import {
  Component,
  ChangeDetectorRef,
  inject,
  OnInit,
  ElementRef,
  ViewChild,
  DestroyRef,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { SpiralFieldDirective } from './spiral-field.directive';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, from, of, catchError } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { ContentfulService } from '../../services/contentful.service';
import { PipesModule } from '../../pipes/pipes.module';
import { environment } from '../../../environments/environment';

const CONFIG = environment.contentful_config;
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [PipesModule, RouterLink, SpiralFieldDirective],
  templateUrl: './home.component.html',
})
export class HomeComponent implements OnInit {
  @ViewChild('aboutDialog') aboutDialog?: ElementRef<HTMLDialogElement>;
  private readonly destroyRef = inject(DestroyRef);
  paused = false;
  about: any = {};
  image: any = '';
  socials: any = [];
  currentWork: any = {};
  isModalOpen: boolean = false;
  private readonly title = inject(Title);

  constructor(
    private cs: ContentfulService,
    private cdr: ChangeDetectorRef,
  ) {}
  ngOnInit() {
    this.title.setTitle(`Home - ${import.meta.env['NG_APP_NAME']}`);
    forkJoin({
      aboutMe: this.cs.getEntry(import.meta.env['NG_APP_ABOUTME']).pipe(catchError(() => of({}))),
      socials: this.cs
        .getEntries({ content_type: CONFIG.contentTypeIds.socials })
        .pipe(catchError(() => of([]))),
      works: from(
        this.cs
          .getEntries({
            content_type: CONFIG.contentTypeIds.works,
            'fields.isResigned': false,
          })
          .pipe(catchError(() => of([]))),
      ),
    })
      .pipe(
        mergeMap(({ aboutMe, socials, works }) => {
          this.about = aboutMe;
          this.socials = socials;
          this.currentWork = works[0]?.fields;

          const { avatar } = this.about;

          return avatar?.sys?.id
            ? from(this.cs.getSingleImg(avatar.sys.id)).pipe(catchError(() => of('')))
            : of('');
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((asset) => {
        this.image = asset;
        this.cdr.markForCheck();
      });
  }

  openModal() {
    this.isModalOpen = true;
    this.aboutDialog?.nativeElement.showModal();
  }

  closeModal() {
    this.isModalOpen = false;
    this.aboutDialog?.nativeElement.close();
  }

  onModalBackdropClick(event: MouseEvent) {
    if (event.target === event.currentTarget) {
      this.closeModal();
    }
  }
}
