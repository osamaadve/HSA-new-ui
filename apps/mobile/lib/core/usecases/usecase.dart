import 'package:dartz/dartz.dart';
import 'package:equatable/equatable.dart';

import '../error/failure.dart';

/// Abstract base class for all use cases
abstract class UseCase<Type, Params> {
  Future<Either<Failure, Type>> call(Params params);
}

/// A use case that doesn't need any parameters
class NoParams extends Equatable {
  @override
  List<Object> get props => [];
}
