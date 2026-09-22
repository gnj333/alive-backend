import { AppError } from '../../shared/errors/app-error.js';

export const selfFriendRequest = () =>
  new AppError(400, 'SELF_FRIEND_REQUEST', 'A friend request cannot be sent to yourself');
export const friendRequestNotAllowed = () =>
  new AppError(409, 'FRIEND_REQUEST_NOT_ALLOWED', 'A friend request is not allowed for these users');
export const friendRequestAlreadyExists = () =>
  new AppError(409, 'FRIEND_REQUEST_ALREADY_EXISTS', 'A friend request already exists between these users');
export const friendRequestNotFound = () =>
  new AppError(404, 'FRIEND_REQUEST_NOT_FOUND', 'Friend request not found');
export const friendshipNotFound = () => new AppError(404, 'FRIENDSHIP_NOT_FOUND', 'Friendship not found');
export const selfBlock = () => new AppError(400, 'SELF_BLOCK', 'You cannot block yourself');
export const blockedUserNotFound = () => new AppError(404, 'BLOCKED_USER_NOT_FOUND', 'Blocked user not found');
