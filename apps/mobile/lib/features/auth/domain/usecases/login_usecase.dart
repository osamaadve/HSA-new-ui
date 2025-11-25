import 'package:dartz/dartz.dart';

import '../entities/user.dart';
import '../repositories/auth_repository.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/usecase.dart';

/// Use case for user login
class LoginUseCase implements UseCase<User, LoginParams> {
  final AuthRepository repository;

  LoginUseCase(this.repository);

  @override
  Future<Either<Failure, User>> call(LoginParams params) async {
    return await repository.login(
      email: params.email,
      password: params.password,
      tenantDomain: params.tenantDomain,
    );
  }
}

/// Parameters for login use case
class LoginParams {
  final String email;
  final String password;
  final String? tenantDomain;

  LoginParams({
    required this.email,
    required this.password,
    this.tenantDomain,
  });
}
