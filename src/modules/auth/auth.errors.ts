import { AppError } from '../../shared/errors/app-error.js';

export function loginAlreadyExists(): AppError {
  return new AppError(409, 'LOGIN_ALREADY_EXISTS', 'Пользователь с таким логином уже существует');
}

export function invalidCredentials(): AppError {
  return new AppError(401, 'INVALID_CREDENTIALS', 'Неверный логин или пароль');
}

export function unauthorized(): AppError {
  return new AppError(401, 'UNAUTHORIZED', 'Требуется авторизация');
}

export function invalidRefreshToken(): AppError {
  return new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token недействителен или истёк');
}
