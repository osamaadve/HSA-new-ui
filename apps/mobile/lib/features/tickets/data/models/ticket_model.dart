import '../../domain/entities/ticket.dart';

/// Ticket model for data layer
class TicketModel extends Ticket {
  const TicketModel({
    required super.id,
    required super.ticketNumber,
    required super.title,
    required super.description,
    required super.status,
    required super.priority,
    required super.category,
    required super.customerId,
    required super.customerName,
    super.customerEmail,
    super.assignedAgentId,
    super.assignedAgentName,
    super.teamId,
    super.tags,
    super.attachments,
    super.metadata,
    required super.createdAt,
    required super.updatedAt,
    super.resolvedAt,
    super.closedAt,
    super.slaDeadline,
  });

  /// Create from JSON
  factory TicketModel.fromJson(Map<String, dynamic> json) {
    return TicketModel(
      id: json['id'] as String,
      ticketNumber: json['ticket_number'] as String,
      title: json['title'] as String,
      description: json['description'] as String,
      status: TicketStatus.fromString(json['status'] as String),
      priority: TicketPriority.fromString(json['priority'] as String),
      category: json['category'] as String,
      customerId: json['customer_id'] as String,
      customerName: json['customer_name'] as String,
      customerEmail: json['customer_email'] as String?,
      assignedAgentId: json['assigned_agent_id'] as String?,
      assignedAgentName: json['assigned_agent_name'] as String?,
      teamId: json['team_id'] as String?,
      tags: (json['tags'] as List<dynamic>?)?.cast<String>() ?? [],
      attachments: (json['attachments'] as List<dynamic>?)
          ?.map((data) => TicketAttachment.fromJson(data as Map<String, dynamic>))
          .toList() ?? [],
      metadata: json['metadata'] as Map<String, dynamic>?,
      createdAt: DateTime.parse(json['created_at'] as String),
      updatedAt: DateTime.parse(json['updated_at'] as String),
      resolvedAt: json['resolved_at'] != null 
          ? DateTime.parse(json['resolved_at'] as String)
          : null,
      closedAt: json['closed_at'] != null 
          ? DateTime.parse(json['closed_at'] as String)
          : null,
      slaDeadline: json['sla_deadline'] != null 
          ? DateTime.parse(json['sla_deadline'] as String)
          : null,
    );
  }

  /// Convert to JSON
  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'ticket_number': ticketNumber,
      'title': title,
      'description': description,
      'status': status.value,
      'priority': priority.value,
      'category': category,
      'customer_id': customerId,
      'customer_name': customerName,
      'customer_email': customerEmail,
      'assigned_agent_id': assignedAgentId,
      'assigned_agent_name': assignedAgentName,
      'team_id': teamId,
      'tags': tags,
      'attachments': attachments.map((attachment) => attachment.toJson()).toList(),
      'metadata': metadata,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
      'resolved_at': resolvedAt?.toIso8601String(),
      'closed_at': closedAt?.toIso8601String(),
      'sla_deadline': slaDeadline?.toIso8601String(),
    };
  }

  /// Create from Ticket entity
  factory TicketModel.fromEntity(Ticket ticket) {
    return TicketModel(
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      title: ticket.title,
      description: ticket.description,
      status: ticket.status,
      priority: ticket.priority,
      category: ticket.category,
      customerId: ticket.customerId,
      customerName: ticket.customerName,
      customerEmail: ticket.customerEmail,
      assignedAgentId: ticket.assignedAgentId,
      assignedAgentName: ticket.assignedAgentName,
      teamId: ticket.teamId,
      tags: ticket.tags,
      attachments: ticket.attachments,
      metadata: ticket.metadata,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      resolvedAt: ticket.resolvedAt,
      closedAt: ticket.closedAt,
      slaDeadline: ticket.slaDeadline,
    );
  }

  /// Copy with method
  TicketModel copyWith({
    String? id,
    String? ticketNumber,
    String? title,
    String? description,
    TicketStatus? status,
    TicketPriority? priority,
    String? category,
    String? customerId,
    String? customerName,
    String? customerEmail,
    String? assignedAgentId,
    String? assignedAgentName,
    String? teamId,
    List<String>? tags,
    List<TicketAttachment>? attachments,
    Map<String, dynamic>? metadata,
    DateTime? createdAt,
    DateTime? updatedAt,
    DateTime? resolvedAt,
    DateTime? closedAt,
    DateTime? slaDeadline,
  }) {
    return TicketModel(
      id: id ?? this.id,
      ticketNumber: ticketNumber ?? this.ticketNumber,
      title: title ?? this.title,
      description: description ?? this.description,
      status: status ?? this.status,
      priority: priority ?? this.priority,
      category: category ?? this.category,
      customerId: customerId ?? this.customerId,
      customerName: customerName ?? this.customerName,
      customerEmail: customerEmail ?? this.customerEmail,
      assignedAgentId: assignedAgentId ?? this.assignedAgentId,
      assignedAgentName: assignedAgentName ?? this.assignedAgentName,
      teamId: teamId ?? this.teamId,
      tags: tags ?? this.tags,
      attachments: attachments ?? this.attachments,
      metadata: metadata ?? this.metadata,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      resolvedAt: resolvedAt ?? this.resolvedAt,
      closedAt: closedAt ?? this.closedAt,
      slaDeadline: slaDeadline ?? this.slaDeadline,
    );
  }
}
