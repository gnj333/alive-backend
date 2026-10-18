import { AppError } from '../../shared/errors/app-error.js';

export const groupNotFound = () => new AppError(404, 'GROUP_NOT_FOUND', 'Group not found');
export const groupMemberNotFound = () =>
  new AppError(404, 'GROUP_MEMBER_NOT_FOUND', 'Group member not found');
