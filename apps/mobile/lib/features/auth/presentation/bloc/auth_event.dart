part of 'auth_bloc.dart';

/// Base class for authentication events
abstract class AuthEvent extends Equatable {
  const AuthEvent();

  @override
  List<Object?> get props => [];
}

/// Event fired when the app initializes to check existing auth state
class AuthInitialized extends AuthEvent {
  const AuthInitialized();
}

/// Event fired when user requests login
class AuthLoginRequested extends AuthEvent {
  final String email;
  final String password;
  final String? tenantDomain;

  const AuthLoginRequested({
    required this.email,
    required this.password,
    this.tenantDomain,
  });

  @override
  List<Object?> get props => [email, password, tenantDomain];
}

/// Event fired when user requests logout
class AuthLogoutRequested extends AuthEvent {
  const AuthLogoutRequested();
}

/// Event fired when user data is updated
class AuthUserUpdated extends AuthEvent {
  final User user;

  const AuthUserUpdated({required this.user});

  @override
  List<Object> get props => [user];
}

/// Event fired when user session expires
class AuthSessionExpired extends AuthEvent {
  const AuthSessionExpired();
}

/// Event fired when tenant setup is required
class AuthTenantRequired extends AuthEvent {
  const AuthTenantRequired();
}
