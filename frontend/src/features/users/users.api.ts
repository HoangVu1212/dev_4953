import { api, type Response } from '../../shared/api/api';

export const employeeRoles = ['ENGINEER', 'TOOL_CRIB', 'OPERATOR'];
export type EmployeeDraft = {
  employeeCode: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  role: string;
};
export type EmailDelivery = 'SENT' | 'FAILED' | 'UNCONFIGURED';
export type InvitationResult = { row: number } & (
  | { status: 'CREATED'; userId: string; emailDelivery: EmailDelivery }
  | { status: 'INVALID' | 'DUPLICATE' | 'FAILED'; message: string }
);
type UserSummary = { total: number; byStatus: Record<string, number | undefined> };

const usersApi = api.injectEndpoints({
  endpoints: (builder) => ({
    userSummary: builder.query<Response<UserSummary>, void>({
      query: () => '/users/summary',
      providesTags: ['Users'],
    }),
    previewEmployeeExcel: builder.mutation<Response<EmployeeDraft[]>, File>({
      query: (file) => {
        const body = new FormData();
        body.append('file', file);
        return { url: '/users/invite-bulk/preview', method: 'POST', body };
      },
    }),
    inviteEmployees: builder.mutation<Response<InvitationResult[]>, EmployeeDraft[]>({
      query: (employees) => ({ url: '/users/invite-bulk', method: 'POST', body: { employees } }),
      invalidatesTags: (_data, error) => (error ? [] : ['Users']),
    }),
  }),
});

export const { useUserSummaryQuery, usePreviewEmployeeExcelMutation, useInviteEmployeesMutation } = usersApi;
