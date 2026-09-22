import { AppError } from '../../shared/errors/app-error.js';

export const userNotFound = () => new AppError(404, 'USER_NOT_FOUND', 'User not found');
export const invalidAvatar = () =>
  new AppError(400, 'INVALID_AVATAR', 'Avatar must be a JPEG, PNG or WebP image up to 5 MB');
export const avatarTooLarge = () => new AppError(413, 'AVATAR_TOO_LARGE', 'Avatar must not exceed 5 MB');
