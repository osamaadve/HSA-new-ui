// =====================================================
// HSA FLUTTER INVITATION ENTITY
// =====================================================
// Domain entity for invitation information
// =====================================================

import 'package:equatable/equatable.dart';

class Invitation extends Equatable {
  final String tenantId;
  final String tenantName;
  final String schemaName;
  final String role;
  final String email;
  final String invitationCode;

  const Invitation({
    required this.tenantId,
    required this.tenantName,
    required this.schemaName,
    required this.role,
    required this.email,
    required this.invitationCode,
  });

  String get roleDisplayName {
    switch (role) {
      case 'system_admin':
        return 'System Administrator';
      case 'support_manager':
        return 'Support Manager';
      case 'support_agent':
        return 'Support Agent';
      case 'customer':
        return 'Customer';
      default:
        return role;
    }
  }

  @override
  List<Object?> get props => [
        tenantId,
        tenantName,
        schemaName,
        role,
        email,
        invitationCode,
      ];
}
