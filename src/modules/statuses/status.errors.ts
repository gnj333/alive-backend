import { AppError } from '../../shared/errors/app-error.js';

export const statusNotFound = () => new AppError(404, 'STATUS_NOT_FOUND', 'Status not found');
export const invalidStatusMetadata = () =>
  new AppError(400, 'INVALID_STATUS_METADATA', 'Status metadata is invalid');
export const invalidStatusImage = () =>
  new AppError(400, 'INVALID_STATUS_IMAGE', 'Status image must be one JPEG, PNG or WebP file');
export const statusImageTooLarge = () =>
  new AppError(413, 'STATUS_IMAGE_TOO_LARGE', 'Status image must not exceed 5 MB');
export const invalidStatusVisibility = () =>
  new AppError(400, 'INVALID_STATUS_VISIBILITY', 'Visibility groups must belong to the status owner');
export const statusContentRequired = () =>
  new AppError(400, 'STATUS_CONTENT_REQUIRED', 'Status must contain text, emoji, mood, activity or an image');
