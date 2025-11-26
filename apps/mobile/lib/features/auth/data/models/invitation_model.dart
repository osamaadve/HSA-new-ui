// =====================================================
// HSA FLUTTER INVITATION MODEL
// =====================================================
// Data model for handling invitation information
// =====================================================

import '../../domain/entities/invitation.dart';

class InvitationModel extends Invitation {
  const InvitationModel({
    required String tenantId,
    required String tenantName,
    required String schemaName,
    required String role,
    required String email,
    required String invitationCode,
  }) : super(
          tenantId: tenantId,
          tenantName: tenantName,
          schemaName: schemaName,
          role: role,
          email: email,
          invitationCode: invitationCode,
        );

  factory InvitationModel.fromJson(Map<String, dynamic> json) {
    return InvitationModel(
      tenantId: json['tenant']?['id'] ?? '',
      tenantName: json['tenant']?['name'] ?? '',
      schemaName: json['tenant']?['schema_name'] ?? '',
      role: json['role'] ?? 'customer',
      email: json['email'] ?? '',
      invitationCode: json['invitation_code'] ?? '',
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'tenant': {
        'id': tenantId,
        'name': tenantName,
        'schema_name': schemaName,
      },
      'role': role,
      'email': email,
      'invitation_code': invitationCode,
    };
  }
}
