import { ComponentFixture, TestBed } from '@angular/core/testing';
import { providePageTestDeps } from '@shared/testing/page-test-providers';

import { ASS17090Component } from './ass17090.component';

describe('ASS17090Component', () => {
  let component: ASS17090Component;
  let fixture: ComponentFixture<ASS17090Component>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ASS17090Component],
      providers: [providePageTestDeps('ASS17090')],
    }).compileComponents();

    fixture = TestBed.createComponent(ASS17090Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
