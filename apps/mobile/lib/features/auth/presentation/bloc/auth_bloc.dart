import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';

import '../../domain/entities/user.dart';
import '../../domain/usecases/login_usecase.dart';
import '../../domain/usecases/logout_usecase.dart';
import '../../domain/usecases/get_current_user_usecase.dart';
import '../../../../core/utils/logger.dart';

part 'auth_event.dart';
part 'auth_state.dart';

/// BLoC for managing authentication state
class AuthBloc extends Bloc<AuthEvent, AuthState> {
  final LoginUseCase _loginUseCase;
  final LogoutUseCase _logoutUseCase;
  final GetCurrentUserUseCase _getCurrentUserUseCase;

  AuthBloc({
    required LoginUseCase loginUseCase,
    required LogoutUseCase logoutUseCase,
    required GetCurrentUserUseCase getCurrentUserUseCase,
  })  : _loginUseCase = loginUseCase,
        _logoutUseCase = logoutUseCase,
        _getCurrentUserUseCase = getCurrentUserUseCase,
        super(AuthInitial()) {
    
    on<AuthInitialized>(_onAuthInitialized);
    on<AuthLoginRequested>(_onLoginRequested);
    on<AuthLogoutRequested>(_onLogoutRequested);
    on<AuthUserUpdated>(_onUserUpdated);
    on<AuthSessionExpired>(_onSessionExpired);
    on<AuthTenantRequired>(_onTenantRequired);
  }

  /// Handle authentication initialization
  Future<void> _onAuthInitialized(
    AuthInitialized event,
    Emitter<AuthState> emit,
  ) async {
    try {
      Logger.bloc('AuthBloc', 'AuthInitialized');
      emit(AuthLoading());

      final result = await _getCurrentUserUseCase();
      
      result.fold(
        (failure) {
          Logger.auth('Auth initialization failed', success: false);
          emit(AuthUnauthenticated());
        },
        (user) {
          if (user != null) {
            Logger.auth('Auth initialization success', userId: user.id);
            emit(AuthAuthenticated(user: user));
          } else {
            Logger.auth('No existing session found');
            emit(AuthUnauthenticated());
          }
        },
      );
    } catch (error, stackTrace) {
      Logger.error('Auth initialization error: $error', stackTrace: stackTrace);
      emit(AuthUnauthenticated());
    }
  }

  /// Handle login request
  Future<void> _onLoginRequested(
    AuthLoginRequested event,
    Emitter<AuthState> emit,
  ) async {
    try {
      Logger.bloc('AuthBloc', 'AuthLoginRequested', state: event.email);
      emit(AuthLoading());

      final result = await _loginUseCase(LoginParams(
        email: event.email,
        password: event.password,
        tenantDomain: event.tenantDomain,
      ));

      result.fold(
        (failure) {
          Logger.auth('Login failed', success: false);
          emit(AuthError(message: failure.message));
          // Return to unauthenticated after showing error
          Future.delayed(const Duration(seconds: 1), () {
            if (!isClosed) {
              emit(AuthUnauthenticated());
            }
          });
        },
        (user) {
          Logger.auth('Login success', userId: user.id);
          emit(AuthAuthenticated(user: user));
        },
      );
    } catch (error, stackTrace) {
      Logger.error('Login error: $error', stackTrace: stackTrace);
      emit(AuthError(message: 'An unexpected error occurred'));
      Future.delayed(const Duration(seconds: 1), () {
        if (!isClosed) {
          emit(AuthUnauthenticated());
        }
      });
    }
  }

  /// Handle logout request
  Future<void> _onLogoutRequested(
    AuthLogoutRequested event,
    Emitter<AuthState> emit,
  ) async {
    try {
      Logger.bloc('AuthBloc', 'AuthLogoutRequested');
      emit(AuthLoading());

      final result = await _logoutUseCase();

      result.fold(
        (failure) {
          Logger.auth('Logout failed', success: false);
          // Even if logout fails, clear local state
          emit(AuthUnauthenticated());
        },
        (_) {
          Logger.auth('Logout success');
          emit(AuthUnauthenticated());
        },
      );
    } catch (error, stackTrace) {
      Logger.error('Logout error: $error', stackTrace: stackTrace);
      // Clear state anyway on error
      emit(AuthUnauthenticated());
    }
  }

  /// Handle user data update
  Future<void> _onUserUpdated(
    AuthUserUpdated event,
    Emitter<AuthState> emit,
  ) async {
    try {
      Logger.bloc('AuthBloc', 'AuthUserUpdated', state: event.user.id);
      
      if (state is AuthAuthenticated) {
        emit(AuthAuthenticated(user: event.user));
      }
    } catch (error, stackTrace) {
      Logger.error('User update error: $error', stackTrace: stackTrace);
    }
  }

  /// Handle session expiration
  Future<void> _onSessionExpired(
    AuthSessionExpired event,
    Emitter<AuthState> emit,
  ) async {
    try {
      Logger.bloc('AuthBloc', 'AuthSessionExpired');
      Logger.auth('Session expired', success: false);
      
      // Clear any stored tokens
      await _logoutUseCase();
      
      emit(AuthSessionExpired());
    } catch (error, stackTrace) {
      Logger.error('Session expiry handling error: $error', stackTrace: stackTrace);
      emit(AuthUnauthenticated());
    }
  }

  /// Handle tenant setup requirement
  Future<void> _onTenantRequired(
    AuthTenantRequired event,
    Emitter<AuthState> emit,
  ) async {
    try {
      Logger.bloc('AuthBloc', 'AuthTenantRequired');
      emit(AuthTenantRequired());
    } catch (error, stackTrace) {
      Logger.error('Tenant required handling error: $error', stackTrace: stackTrace);
    }
  }

  /// Get current user if authenticated
  User? get currentUser {
    final currentState = state;
    if (currentState is AuthAuthenticated) {
      return currentState.user;
    }
    return null;
  }

  /// Check if user is authenticated
  bool get isAuthenticated => state is AuthAuthenticated;

  /// Check if user has specific role
  bool hasRole(UserRole role) {
    final user = currentUser;
    return user?.role == role;
  }

  /// Check if user has any of the specified roles
  bool hasAnyRole(List<UserRole> roles) {
    final user = currentUser;
    return user != null && roles.contains(user.role);
  }

  /// Check if user is support staff
  bool get isSupportStaff => currentUser?.isSupportStaff ?? false;

  /// Check if user is admin
  bool get isAdmin => currentUser?.isAdmin ?? false;

  /// Check if user is customer
  bool get isCustomer => currentUser?.isCustomer ?? false;
}

/// Use case parameters for login
class LoginParams extends Equatable {
  final String email;
  final String password;
  final String? tenantDomain;

  const LoginParams({
    required this.email,
    required this.password,
    this.tenantDomain,
  });

  @override
  List<Object?> get props => [email, password, tenantDomain];
}
