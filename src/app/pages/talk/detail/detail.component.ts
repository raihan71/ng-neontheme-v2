import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Title, Meta } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { HttpService } from './../../../services/http.service';
import { SkeletonComponent } from '../../../shared/skeleton/skeleton.component';
import { PipesModule } from '../../../pipes/pipes.module';
import { ContentfulService } from '../../../services/contentful.service';
import { service } from '../../../constant/service';
import { BreadcrumbComponent } from '../../../shared/breadcrumb/breadcrumb.component';

@Component({
  selector: 'app-talk-detail',
  standalone: true,
  imports: [SkeletonComponent, BreadcrumbComponent, PipesModule],
  templateUrl: './detail.component.html',
  styles: [
    `
      .mt-80 {
        margin-top: 80px;
      }
    `,
  ],
})
export class DetailComponent implements OnInit {
  show: boolean = false;
  private readonly title = inject(Title);
  private readonly metaTag = inject(Meta);
  breadcrumb: any[] = [
    { label: 'Home', url: '/' },
    { label: 'Talks', url: '/talk' },
    { label: 'Detail', url: '' }, // Default label for "Detail"
  ];
  talk: any = {};
  quote: {
    id?: number;
    author: string;
    quote: string;
  } | null = null;

  constructor(
    private cs: ContentfulService,
    private route: ActivatedRoute,
    private httpService: HttpService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const entry$ = this.cs.getEntry(this.route.snapshot.paramMap.get('id'));
    const quote$ = this.httpService.get(service.randomQuote);
    forkJoin({
      entry: entry$,
      quote: quote$,
    }).subscribe({
      next: ({ entry, quote }) => {
        this.title.setTitle(`${entry['title']} - Talk by ${import.meta.env['NG_APP_NAME']}`);
        this.metaTag.updateTag({
          name: 'description',
          content: `${entry['shortDesc']}`,
        });
        this.metaTag.updateTag({
          property: 'og:site_name',
          content: `${entry['title']} - Talk by ${import.meta.env['NG_APP_NAME']}`,
        });
        this.metaTag.updateTag({
          property: 'og:title',
          content: `${entry['title']} - Talk by ${import.meta.env['NG_APP_NAME']}`,
        });
        this.metaTag.updateTag({
          property: 'og:description',
          content: `${entry['shortDesc']}`,
        });
        this.metaTag.updateTag({
          property: 'og:url',
          content: `/talk/${this.route.snapshot.paramMap.get('id')}`,
        });
        this.metaTag.updateTag({
          name: 'twitter:title',
          content: `${entry['title']} - Talk by ${import.meta.env['NG_APP_NAME']}`,
        });
        this.metaTag.updateTag({
          name: 'twitter:description',
          content: `${entry['title']} - Talk by ${import.meta.env['NG_APP_NAME']}`,
        });

        this.talk = entry;
        this.quote = this.selectRandomQuote(quote);

        // Update breadcrumb label for "Detail"
        this.breadcrumb = this.breadcrumb.map((item) =>
          item.label === 'Detail' ? { ...item, label: entry['title'] } : item,
        );

        this.show = true;
        this.cdr.detectChanges(); // Trigger change detection
      },
      error: (err) => {
        console.error(err);
      },
    });
  }

  private selectRandomQuote(payload: any) {
    if (payload?.quotes && Array.isArray(payload.quotes) && payload.quotes.length > 0) {
      const randomIndex = Math.floor(Math.random() * payload.quotes.length);
      return payload.quotes[randomIndex];
    }

    if (payload?.quote && payload?.author) {
      return {
        id: payload.id,
        quote: payload.quote,
        author: payload.author,
      };
    }

    return null;
  }
}
