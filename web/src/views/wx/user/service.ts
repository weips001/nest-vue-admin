import type { ListResult, Result } from '@/types/global'
import request from '@/utils/request.ts'

export interface WxMember { id: string; nickName: string; status: string; remark: string | null; provider: string; createdAt: string; lastLoginAt: string; avatarFile: { url: string } | null }
export interface MemberQuery { current: number; pageSize: number; id?: string; nickName?: string; status?: string }
export const listMembers = (params: MemberQuery): Promise<ListResult<WxMember>> => request('/wx-user', { method: 'GET', params })
export const getMember = (id: string): Promise<Result<WxMember>> => request(`/wx-user/${id}`, { method: 'GET' })
export const setMemberStatus = (id: string, status: string): Promise<Result> => request(`/wx-user/${id}/status`, { method: 'PUT', data: { status } })
export const setMemberRemark = (id: string, remark: string): Promise<Result> => request(`/wx-user/${id}/remark`, { method: 'PUT', data: { remark } })
