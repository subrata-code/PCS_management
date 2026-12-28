import { randomUUID } from 'node:crypto';
import type {
  DepartmentDto,
  DepartmentInput,
  DesignationDto,
  DesignationInput,
  HolidayDto,
  HolidayInput,
  LeaveTypeDto,
  LeaveTypeInput,
  LocationDto,
  LocationInput,
  ShiftDto,
  ShiftInput,
} from '@office-pulse/shared';
import type {
  EmployeeCreateData,
  EmployeeFilter,
  EmployeeRecord,
  OrgStore,
} from '../services/orgStore.js';

export class MemoryOrgStore implements OrgStore {
  public readonly departments = new Map<string, DepartmentDto>();
  public readonly designations = new Map<string, DesignationDto>();
  public readonly locations = new Map<string, LocationDto>();
  public readonly shifts = new Map<string, ShiftDto>();
  public readonly holidays = new Map<string, HolidayDto>();
  public readonly leaveTypes = new Map<string, LeaveTypeDto>();
  public readonly employees = new Map<string, EmployeeRecord>();

  private nowIso() {
    return new Date().toISOString();
  }

  async listDepartments() {
    return Array.from(this.departments.values());
  }
  async findDepartmentById(id: string) {
    return this.departments.get(id) ?? null;
  }
  async createDepartment(input: DepartmentInput) {
    const item: DepartmentDto = {
      id: randomUUID(),
      name: input.name,
      code: input.code,
      description: input.description ?? '',
      headEmployeeId: input.headEmployeeId ?? null,
      createdAt: this.nowIso(),
      updatedAt: this.nowIso(),
    };
    this.departments.set(item.id, item);
    return item;
  }
  async updateDepartment(id: string, input: Partial<DepartmentInput>) {
    const cur = this.departments.get(id);
    if (!cur) return null;
    const next = { ...cur, ...input, id: cur.id, updatedAt: this.nowIso() };
    this.departments.set(id, next);
    return next;
  }
  async deleteDepartment(id: string) {
    return this.departments.delete(id);
  }

  async listDesignations() {
    return Array.from(this.designations.values());
  }
  async createDesignation(input: DesignationInput) {
    const item: DesignationDto = {
      id: randomUUID(),
      name: input.name,
      code: input.code,
      level: input.level,
      departmentId: input.departmentId ?? null,
      createdAt: this.nowIso(),
      updatedAt: this.nowIso(),
    };
    this.designations.set(item.id, item);
    return item;
  }
  async updateDesignation(id: string, input: Partial<DesignationInput>) {
    const cur = this.designations.get(id);
    if (!cur) return null;
    const next = { ...cur, ...input, id: cur.id, updatedAt: this.nowIso() };
    this.designations.set(id, next);
    return next;
  }
  async deleteDesignation(id: string) {
    return this.designations.delete(id);
  }

  async listLocations() {
    return Array.from(this.locations.values());
  }
  async createLocation(input: LocationInput) {
    const item: LocationDto = {
      id: randomUUID(),
      name: input.name,
      code: input.code,
      city: input.city,
      state: input.state,
      address: input.address ?? '',
      timezone: input.timezone,
      createdAt: this.nowIso(),
      updatedAt: this.nowIso(),
    };
    this.locations.set(item.id, item);
    return item;
  }
  async updateLocation(id: string, input: Partial<LocationInput>) {
    const cur = this.locations.get(id);
    if (!cur) return null;
    const next = { ...cur, ...input, id: cur.id, updatedAt: this.nowIso() };
    this.locations.set(id, next);
    return next;
  }
  async deleteLocation(id: string) {
    return this.locations.delete(id);
  }

  async listShifts() {
    return Array.from(this.shifts.values());
  }
  async createShift(input: ShiftInput) {
    const item: ShiftDto = {
      id: randomUUID(),
      ...input,
      createdAt: this.nowIso(),
      updatedAt: this.nowIso(),
    };
    this.shifts.set(item.id, item);
    return item;
  }
  async updateShift(id: string, input: Partial<ShiftInput>) {
    const cur = this.shifts.get(id);
    if (!cur) return null;
    const next = { ...cur, ...input, id: cur.id, updatedAt: this.nowIso() };
    this.shifts.set(id, next);
    return next;
  }
  async deleteShift(id: string) {
    return this.shifts.delete(id);
  }

  async listHolidays() {
    return Array.from(this.holidays.values());
  }
  async createHoliday(input: HolidayInput) {
    const item: HolidayDto = {
      id: randomUUID(),
      name: input.name,
      dateKey: input.dateKey,
      locationId: input.locationId ?? null,
      optional: input.optional,
      createdAt: this.nowIso(),
      updatedAt: this.nowIso(),
    };
    this.holidays.set(item.id, item);
    return item;
  }
  async updateHoliday(id: string, input: Partial<HolidayInput>) {
    const cur = this.holidays.get(id);
    if (!cur) return null;
    const next = { ...cur, ...input, id: cur.id, updatedAt: this.nowIso() };
    this.holidays.set(id, next);
    return next;
  }
  async deleteHoliday(id: string) {
    return this.holidays.delete(id);
  }

  async listLeaveTypes() {
    return Array.from(this.leaveTypes.values());
  }
  async createLeaveType(input: LeaveTypeInput) {
    const item: LeaveTypeDto = {
      id: randomUUID(),
      ...input,
      createdAt: this.nowIso(),
      updatedAt: this.nowIso(),
    };
    this.leaveTypes.set(item.id, item);
    return item;
  }
  async updateLeaveType(id: string, input: Partial<LeaveTypeInput>) {
    const cur = this.leaveTypes.get(id);
    if (!cur) return null;
    const next = { ...cur, ...input, id: cur.id, updatedAt: this.nowIso() };
    this.leaveTypes.set(id, next);
    return next;
  }
  async deleteLeaveType(id: string) {
    return this.leaveTypes.delete(id);
  }

  async listEmployees(filter?: EmployeeFilter) {
    const q = filter?.search?.trim().toLowerCase() ?? '';
    return Array.from(this.employees.values()).filter((e) => {
      if (e.isDeleted) return false;
      if (filter?.departmentId && e.departmentId !== filter.departmentId) return false;
      if (filter?.locationId && e.locationId !== filter.locationId) return false;
      if (filter?.status && e.status !== filter.status) return false;
      if (filter?.employmentType && e.employmentType !== filter.employmentType) return false;
      if (
        q &&
        !e.fullName.toLowerCase().includes(q) &&
        !e.employeeCode.toLowerCase().includes(q) &&
        !e.workEmail.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }
  async findEmployeeById(id: string) {
    const emp = this.employees.get(id);
    return emp && !emp.isDeleted ? { ...emp } : null;
  }
  async findEmployeeByCode(code: string) {
    const target = code.trim().toUpperCase();
    for (const emp of this.employees.values()) {
      if (!emp.isDeleted && emp.employeeCode === target) return { ...emp };
    }
    return null;
  }
  async findEmployeeByEmail(email: string) {
    const target = email.trim().toLowerCase();
    for (const emp of this.employees.values()) {
      if (!emp.isDeleted && emp.workEmail === target) return { ...emp };
    }
    return null;
  }
  async createEmployee(data: EmployeeCreateData) {
    const now = new Date();
    const record: EmployeeRecord = {
      ...data,
      userId: data.userId ?? null,
      id: randomUUID(),
      offboardedAt: null,
      offboardReason: null,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    };
    this.employees.set(record.id, record);
    return { ...record };
  }
  async updateEmployee(id: string, patch: Partial<EmployeeRecord>) {
    const cur = this.employees.get(id);
    if (!cur || cur.isDeleted) return null;
    const next: EmployeeRecord = { ...cur, ...patch, id: cur.id, updatedAt: new Date() };
    this.employees.set(id, next);
    return { ...next };
  }
}
