import { ComponentFixture, TestBed } from '@angular/core/testing';
import { providePageTestDeps } from '@shared/testing/page-test-providers';

import { ASS17030Component } from './ass17030.component';

describe('ASS17030Component', () => {
  let component: ASS17030Component;
  let fixture: ComponentFixture<ASS17030Component>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ASS17030Component],
      providers: [providePageTestDeps('ASS17030')],
    }).compileComponents();

    fixture = TestBed.createComponent(ASS17030Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
