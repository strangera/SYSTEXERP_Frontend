import { ComponentFixture, TestBed } from '@angular/core/testing';
import { providePageTestDeps } from '@shared/testing/page-test-providers';
import { of } from 'rxjs';

import { DropdownApiService } from '../../../service/utility/dropdown-api.service';
import { DropDownListService } from '../../../service/utility/dropDownList.service';
import { TLS41010Item } from '../tls41010/tls41010.model';
import { TLS41010CRUComponent } from './tls41010-cru.component';

describe('TLS41010CRUComponent 環境變數(範本)帶入清機提示', () => {
  let component: TLS41010CRUComponent;
  let fixture: ComponentFixture<TLS41010CRUComponent>;

  /** 組一筆範本：只填測試關心的欄位，其餘不給(undefined 會被略過) */
  const makeTmpl = (tmplNo: string, settleDD: string | null, settleHHNN: string | null): TLS41010Item =>
    ({ ECR_TmplNo: tmplNo, ECR_SettleDD: settleDD, ECR_SettleHHNN: settleHHNN }) as unknown as TLS41010Item;

  const hhnn = (): string => {
    const d = component.dataForm.controls.ECR_SettleHHNN.value as Date;
    return `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  };

  /** 表單先放使用者原本的清機提示(與預設值不同)，再切換範本 */
  const selectTmpl = (tmplNo: string): void => {
    const orig = new Date();
    orig.setHours(8, 30, 0, 0);
    component.dataForm.patchValue({ ECR_SettleDD: 'N', ECR_SettleHHNN: orig }, { emitEvent: false });
    component.dataForm.controls.ECR_TmplNo.setValue(tmplNo as never);
  };

  beforeEach(async () => {
    const empty = of([]);
    await TestBed.configureTestingModule({
      imports: [TLS41010CRUComponent],
      providers: [
        providePageTestDeps('TLS41010'),
        {
          provide: DropdownApiService,
          useValue: {
            queryTltTalentActiveContract: () => empty,
            queryPos10015: () => empty,
            queryPos2001: () => empty,
            queryPos2002: () => empty,
            queryPos2002Location: () => empty,
          },
        },
        {
          provide: DropDownListService,
          useValue: {
            queryPOS1002TML_ALL_DropDownList: () => of({ Data: [] }),
            queryTLS42010DropDownList: () => of({ Data: [] }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TLS41010CRUComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.tmplDetailList = [
      makeTmpl('BOTH', 'T', '2330'),
      makeTmpl('NODD', '', '2330'),
      makeTmpl('NOTIME', 'T', null),
      makeTmpl('NONE', null, ''),
    ];
  });

  it('日期與時間皆有值：兩欄都被範本覆蓋', () => {
    selectTmpl('BOTH');
    expect(component.dataForm.controls.ECR_SettleDD.value).toBe('T');
    expect(hhnn()).toBe('2330');
  });

  it('範本日期為空：保留表單原日期，時間照常覆蓋', () => {
    selectTmpl('NODD');
    expect(component.dataForm.controls.ECR_SettleDD.value).toBe('N');
    expect(hhnn()).toBe('2330');
  });

  it('範本時間為空：保留表單原時間，日期照常覆蓋', () => {
    selectTmpl('NOTIME');
    expect(component.dataForm.controls.ECR_SettleDD.value).toBe('T');
    expect(hhnn()).toBe('0830');
  });

  it('範本日期與時間皆空：兩欄都保留表單原值', () => {
    selectTmpl('NONE');
    expect(component.dataForm.controls.ECR_SettleDD.value).toBe('N');
    expect(hhnn()).toBe('0830');
  });
});
