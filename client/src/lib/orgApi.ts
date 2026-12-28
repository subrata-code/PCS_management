import type {
  CsvImportCommitResponse,
  CsvImportPreviewResponse,
  DepartmentDto,
  DepartmentInput,
  DesignationDto,
  DesignationInput,
  EmployeeDirectoryDto,
  EmployeeProfileDto,
  HolidayDto,
  HolidayInput,
  LeaveTypeDto,
  LeaveTypeInput,
  LocationDto,
  LocationInput,
  ShiftDto,
  ShiftInput,
} from '@office-pulse/shared';
import { apiRequest } from './api';

function makeCrud<Dto, Input>(resource: string) {
  return {
    list() {
      return apiRequest<{ items: Dto[] }>(`/org/${resource}`).then((r) => r.items);
    },
    create(input: Input) {
      return apiRequest<{ item: Dto }>(`/org/${resource}`, {
        method: 'POST',
        body: input,
      }).then((r) => r.item);
    },
    update(id: string, input: Partial<Input>) {
      return apiRequest<{ item: Dto }>(`/org/${resource}/${id}`, {
        method: 'PATCH',
        body: input,
      }).then((r) => r.item);
    },
    remove(id: string) {
      return apiRequest<{ deleted: boolean }>(`/org/${resource}/${id}`, {
        method: 'DELETE',
      });
    },
  };
}

export const orgApi = {
  departments: makeCrud<DepartmentDto, DepartmentInput>('departments'),
  designations: makeCrud<DesignationDto, DesignationInput>('designations'),
  locations: makeCrud<LocationDto, LocationInput>('locations'),
  shifts: makeCrud<ShiftDto, ShiftInput>('shifts'),
  holidays: makeCrud<HolidayDto, HolidayInput>('holidays'),
  leaveTypes: makeCrud<LeaveTypeDto, LeaveTypeInput>('leave-types'),
};

export interface EmployeeListParams {
  search?: string;
  departmentId?: string;
  locationId?: string;
  status?: string;
}

export const employeesApi = {
  list(params: EmployeeListParams = {}) {
    const query = new URLSearchParams();
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.departmentId) query.set('departmentId', params.departmentId);
    if (params.locationId) query.set('locationId', params.locationId);
    if (params.status) query.set('status', params.status);
    const qs = query.toString();
    return apiRequest<{ items: EmployeeDirectoryDto[] }>(
      `/employees${qs ? `?${qs}` : ''}`,
    ).then((r) => r.items);
  },
  get(id: string) {
    return apiRequest<{ employee: EmployeeProfileDto }>(`/employees/${id}`).then(
      (r) => r.employee,
    );
  },
  create(input: Record<string, unknown>) {
    return apiRequest<{ employee: EmployeeProfileDto }>('/employees', {
      method: 'POST',
      body: input,
    }).then((r) => r.employee);
  },
  update(id: string, input: Record<string, unknown>) {
    return apiRequest<{ employee: EmployeeProfileDto }>(`/employees/${id}`, {
      method: 'PATCH',
      body: input,
    }).then((r) => r.employee);
  },
  offboard(id: string, input: { offboardedAt: string; reason: string }) {
    return apiRequest<{ employee: EmployeeProfileDto }>(`/employees/${id}/offboard`, {
      method: 'POST',
      body: input,
    }).then((r) => r.employee);
  },
  previewCsv(csvText: string) {
    return apiRequest<CsvImportPreviewResponse>('/employees/import/preview', {
      method: 'POST',
      body: { csvText },
    });
  },
  commitCsv(csvText: string) {
    return apiRequest<CsvImportCommitResponse>('/employees/import/commit', {
      method: 'POST',
      body: { csvText },
    });
  },
};
