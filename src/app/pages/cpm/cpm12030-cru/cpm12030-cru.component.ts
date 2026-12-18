import { AsyncPipe, NgIf } from '@angular/common';
import { Component, OnInit, ViewChild } from '@angular/core';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { untilDestroyed } from '@ngneat/until-destroy';
import { TranslateModule } from '@ngx-translate/core';
import { CPM12030Data, Cpm12030Service, CSS10031Data } from '@service/api/cpm/cpm12030.service';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { BasicCruPageComponent } from '@shared/componentextends/basic-crupage/basic-cru-page.component';
import { TableEditComponent } from '@shared/components/table-edit/table-edit.component';
import { EditColumn } from '@shared/components/table-edit/table-edit.model';
import { validateRequired } from '@shared/components/table-edit/validate-field.model';
import { PanelModule } from 'primeng/panel';
import { finalize } from 'rxjs';
import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { DropdownComponent } from '../../../shared/components/dropdown/dropdown.component';
import { InputTextComponent } from '../../../shared/components/input-text/input-text.component';
@Component({
  selector: 'app-cpm12030-cru',
  templateUrl: './cpm12030-cru.component.html',
  standalone: true,
  imports: [TableEditComponent, AsyncPipe, MenubarComponent, PanelModule, FormsModule, ReactiveFormsModule, InputTextComponent, DropdownComponent, ButtonComponent, NgIf, TranslateModule]
})
export class CPM12030CRUComponent extends BasicCruPageComponent<CPM12030Data> implements OnInit {
  dataForm = this.formBuilder.nonNullable.group({
    ID: [0],
    KIND_ID: [null, [Validators.required, Validators.maxLength(10)]],
    KIND_SubID: [{ value: '系統自動編號', disabled: true }, [Validators.required, Validators.maxLength(40)]],
    KIND_SubName: [null, [Validators.required]],
  });
  KIND_IDOptions$ = this.dropdown.queryCss1002();

  // 意見類別細項 (CSS10031) table
  kindColumns: EditColumn[] = [
    {
      field: 'KIND_Name',
      header: '類別資訊名稱',
      type: 'input',
      validate: [validateRequired]
    }
  ];
  kindData: CSS10031Data[] = [];

  constructor(
    private readonly cpm12030Service: Cpm12030Service,
    private readonly dropdown: DropdownApiService
  ) {
    super();
  }

  ngOnInit(): void {
    this.initializePage('CPM12030', this.dataForm);
    if (!this.isFormCreateable && this.rowdata) {
      const id = this.rowdata.ID;
      const kindSubId = this.rowdata.KIND_SubID;
      this.cpm12030Service.queryCPM12030Detail({ ID: id, KIND_SubID: kindSubId })
        .pipe(untilDestroyed(this), finalize(() => this.loading = false))
        .subscribe(response => {
          this.kindData = response.Data.KindItems;
        });
    }
  }

  @ViewChild('kindTable') kindTableComponent!: TableEditComponent;

  onSubmit(frm: FormGroup) {
    this.handleSubmit(frm, () => {
      const kindValid = this.kindTableComponent.validateAndShowErrors();
      if (!kindValid) {
        this.loading = false;
        return;
      }
      const params = {
        ID: this.isFormCreateable ? undefined : frm.get('ID')?.value,
        KIND_ID: frm.get('KIND_ID')?.value,
        KIND_SubID: this.isFormCreateable ? undefined : frm.getRawValue().KIND_SubID,
        KIND_SubName: frm.get('KIND_SubName')?.value,
        CLASS_IDs: [], // 責任單位改由 CPM12050 依組織帶出；後端 CLASS_IDs 為 required，固定送空陣列
        CSS10031Items: this.kindData.map(item => ({ ID: item.ID ?? 0, KIND_Name: item.KIND_Name }))
      }
      const $request = this.isFormCreateable ? this.cpm12030Service.createCPM12030(params) : this.cpm12030Service.updateCPM12030(params);
      $request.pipe(untilDestroyed(this), finalize(() => this.loading = false)).subscribe(response => {
        this.messageService.successBubble(response.Message);
        if (this.isFormCreateable) {
          this.dataForm.reset();
          this.kindData = [];
        } else {
          this.onCancel();
        }
      })
    })
  }
  onClear() {
    this.dataForm.reset();
    this.kindData = [];
  }
}
