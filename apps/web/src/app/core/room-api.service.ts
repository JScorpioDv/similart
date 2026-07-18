import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { CreateRoomResponse } from '@similart/shared-types';
import { Observable } from 'rxjs';
import { API_URL } from './config';

@Injectable({ providedIn: 'root' })
export class RoomApiService {
  private readonly http = inject(HttpClient);

  createRoom(): Observable<CreateRoomResponse> {
    return this.http.post<CreateRoomResponse>(`${API_URL}/rooms`, {});
  }
}
