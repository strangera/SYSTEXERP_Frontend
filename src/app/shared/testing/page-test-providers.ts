import { DatePipe } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentProviders, importProvidersFrom, Provider } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, UrlSegment } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

/**
 * 頁面元件單元測試共用 providers（只給 *.spec.ts 用）。
 * ActivatedRoute 帶一段網址：app-table-report 會讀路由最後一段當 tableKey，空路由會丟例外。
 */
export function providePageTestDeps(progNo: string): (Provider | EnvironmentProviders)[] {
  const url = [new UrlSegment(progNo, {})];
  const paramMap = convertToParamMap({});
  return [
    provideHttpClient(),
    provideHttpClientTesting(),
    provideRouter([]),
    provideNoopAnimations(),
    DatePipe,
    importProvidersFrom(TranslateModule.forRoot()),
    MessageService,
    {
      provide: ActivatedRoute,
      useValue: {
        snapshot: { data: {}, url, params: {}, queryParams: {}, paramMap, queryParamMap: paramMap },
        url: of(url),
        data: of({}),
        params: of({}),
        queryParams: of({}),
        paramMap: of(paramMap),
        queryParamMap: of(paramMap),
      },
    },
  ];
}
