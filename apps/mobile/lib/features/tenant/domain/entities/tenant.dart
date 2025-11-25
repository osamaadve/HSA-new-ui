import 'package:equatable/equatable.dart';

/// Tenant entity representing an organization in the HSA system
class Tenant extends Equatable {
  final String id;
  final String name;
  final String domain;
  final String subdomain;
  final String? logo;
  final String? description;
  final Map<String, dynamic>? settings;
  final Map<String, dynamic>? branding;
  final bool isActive;
  final DateTime createdAt;
  final DateTime updatedAt;

  const Tenant({
    required this.id,
    required this.name,
    required this.domain,
    required this.subdomain,
    this.logo,
    this.description,
    this.settings,
    this.branding,
    this.isActive = true,
    required this.createdAt,
    required this.updatedAt,
  });

  @override
  List<Object?> get props => [
    id,
    name,
    domain,
    subdomain,
    logo,
    description,
    settings,
    branding,
    isActive,
    createdAt,
    updatedAt,
  ];

  /// Create a copy with updated fields
  Tenant copyWith({
    String? id,
    String? name,
    String? domain,
    String? subdomain,
    String? logo,
    String? description,
    Map<String, dynamic>? settings,
    Map<String, dynamic>? branding,
    bool? isActive,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return Tenant(
      id: id ?? this.id,
      name: name ?? this.name,
      domain: domain ?? this.domain,
      subdomain: subdomain ?? this.subdomain,
      logo: logo ?? this.logo,
      description: description ?? this.description,
      settings: settings ?? this.settings,
      branding: branding ?? this.branding,
      isActive: isActive ?? this.isActive,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}
