import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse } from '@shared/utils/rxjs-operators/validate-api-response';
import { environment } from '../../../../environments/environment';

export interface TLS11030FloorRow {
  building_no: string;
  building_label: string;
  floor_no: string;
  floor_desc: string;
  image_url: string;
  image_exists: boolean;
}

export interface MapPolygonPoint { x: number; y: number; }

export interface MapPolygonItem {
  LOCATION_No: string;
  points: MapPolygonPoint[];
}

export interface MapPolygonRow {
  LOCATION_No: string;
  map_points: string;  // JSON string
}

@Injectable({ providedIn: 'root' })
export class TLS11030Service {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.ApiUrl}/TLS0000/TLS1000`;

  queryTLS11030(): Observable<ApiResponse<TLS11030FloorRow[]>> {
    return this.http.post<ApiResponse<TLS11030FloorRow[]>>(`${this.apiUrl}/queryTLS11030`, {});
  }

  uploadFloorImage(building_no: string, floor_no: string, floor_desc: string, file: File): Observable<ApiResponse<string>> {
    const form = new FormData();
    form.append('building_no', building_no);
    form.append('floor_no', floor_no);
    form.append('floor_desc', floor_desc);
    form.append('file', file);
    return this.http.post<ApiResponse<string>>(`${this.apiUrl}/uploadFloorImage`, form);
  }

  getMapPolygons(building_no: string, floor_no: string): Observable<ApiResponse<MapPolygonRow[]>> {
    return this.http.post<ApiResponse<MapPolygonRow[]>>(
      `${this.apiUrl}/getMapPolygons`, { building_no, floor_no });
  }

  saveMapPolygons(building_no: string, floor_no: string, polygons: MapPolygonItem[]): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(
      `${this.apiUrl}/saveMapPolygons`, { building_no, floor_no, polygons });
  }
}
