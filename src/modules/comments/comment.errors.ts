import { AppError } from '../../shared/errors/app-error.js';

export const commentNotFound = () => new AppError(404, 'COMMENT_NOT_FOUND', 'Comment not found');
