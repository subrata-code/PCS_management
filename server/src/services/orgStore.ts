import type {
  DepartmentDto,
  DepartmentInput,
  DesignationDto,
  DesignationInput,
  EmployeeStatus,
  EmploymentType,
  HolidayDto,
  HolidayInput,
  LeaveTypeDto,
  LeaveTypeInput,
  LocationDto,
  LocationInput,
  ShiftDto,
  ShiftInput,
} from '@office-pulse/shared';

export interface EmployeeRecord {
  id: string;
  userId: string | null;
  employeeCode: string;
  fullName: string;
  workEmail: string;
  departmentId: string | null;
  designationId: string | null;
  shiftId: string | null;
  locationId: string | null;
  reportingManagerId: string | null;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinedOn: string;
  probationEndsOn: string | null;
  offboardedAt: string | null;
  offboardReason: string | null;
  phone: string;
  personalEmail: string;
  dateOfBirth: string | null;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  panEncrypted: string | null;
  panLast4: string | null;
  aadhaarEncrypted: string | null;
  aadhaarLast4: string | null;
  bankAccountEncrypted: string | null;
  bankAccountLast4: string | null;
  bankIfsc: string;
  bankName: string;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EmployeeFilter {
  search?: string;
  departmentId?: string;
  locationId?: string;
  status?: EmployeeStatus;
  employmentType?: EmploymentType;
}

export interface EmployeeCreateData {
  userId?: string | null;
  employeeCode: string;
  fullName: string;
  workEmail: string;
  departmentId: string | null;
  designationId: string | null;
  shiftId: string | null;
  locationId: string | null;
  reportingManagerId: string | null;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinedOn: string;
  probationEndsOn: string | null;
  phone: string;
  personalEmail: string;
  dateOfBirth: string | null;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  panEncrypted: string | null;
  panLast4: string | null;
  aadhaarEncrypted: string | null;
  aadhaarLast4: string | null;
  bankAccountEncrypted: string | null;
  bankAccountLast4: string | null;
  bankIfsc: string;
  bankName: string;
  createdBy: string | null;
}

export interface OrgStore {
  // Departments
  listDepartments(): Promise<DepartmentDto[]>;
  findDepartmentById(id: string): Promise<DepartmentDto | null>;
  createDepartment(input: DepartmentInput, actorId: string): Promise<DepartmentDto>;
  updateDepartment(id: string, input: Partial<DepartmentInput>): Promise<DepartmentDto | null>;
  deleteDepartment(id: string): Promise<boolean>;

  // Designations
  listDesignations(): Promise<DesignationDto[]>;
  createDesignation(input: DesignationInput, actorId: string): Promise<DesignationDto>;
  updateDesignation(id: string, input: Partial<DesignationInput>): Promise<DesignationDto | null>;
  deleteDesignation(id: string): Promise<boolean>;

  // Locations
  listLocations(): Promise<LocationDto[]>;
  createLocation(input: LocationInput, actorId: string): Promise<LocationDto>;
  updateLocation(id: string, input: Partial<LocationInput>): Promise<LocationDto | null>;
  deleteLocation(id: string): Promise<boolean>;

  // Shifts
  listShifts(): Promise<ShiftDto[]>;
  createShift(input: ShiftInput, actorId: string): Promise<ShiftDto>;
  updateShift(id: string, input: Partial<ShiftInput>): Promise<ShiftDto | null>;
  deleteShift(id: string): Promise<boolean>;

  // Holidays
  listHolidays(): Promise<HolidayDto[]>;
  createHoliday(input: HolidayInput, actorId: string): Promise<HolidayDto>;
  updateHoliday(id: string, input: Partial<HolidayInput>): Promise<HolidayDto | null>;
  deleteHoliday(id: string): Promise<boolean>;

  // Leave types
  listLeaveTypes(): Promise<LeaveTypeDto[]>;
  createLeaveType(input: LeaveTypeInput, actorId: string): Promise<LeaveTypeDto>;
  updateLeaveType(id: string, input: Partial<LeaveTypeInput>): Promise<LeaveTypeDto | null>;
  deleteLeaveType(id: string): Promise<boolean>;

  // Employees
  listEmployees(filter?: EmployeeFilter): Promise<EmployeeRecord[]>;
  findEmployeeById(id: string): Promise<EmployeeRecord | null>;
  findEmployeeByCode(code: string): Promise<EmployeeRecord | null>;
  findEmployeeByEmail(email: string): Promise<EmployeeRecord | null>;
  createEmployee(data: EmployeeCreateData): Promise<EmployeeRecord>;
  updateEmployee(id: string, patch: Partial<EmployeeRecord>): Promise<EmployeeRecord | null>;
}
