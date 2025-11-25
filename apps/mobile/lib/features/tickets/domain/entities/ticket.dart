import 'package:equatable/equatable.dart';

/// Ticket entity representing a support ticket
class Ticket extends Equatable {
  final String id;
  final String ticketNumber;
  final String title;
  final String? description;
  final TicketStatus status;
  final TicketPriority priority;
  final String categoryId;
  final String? categoryName;
  final String customerId;
  final String? customerName;
  final String? customerEmail;
  final String? assigneeId;
  final String? assigneeName;
  final String? teamId;
  final String? teamName;
  final DateTime createdAt;
  final DateTime updatedAt;
  final DateTime? assignedAt;
  final DateTime? firstResponseAt;
  final DateTime? resolvedAt;
  final DateTime? closedAt;
  final DateTime? slaDeadline;
  final List<String> tags;
  final Map<String, dynamic>? metadata;
  final TicketSource source;

  const Ticket({
    required this.id,
    required this.ticketNumber,
    required this.title,
    this.description,
    required this.status,
    required this.priority,
    required this.categoryId,
    this.categoryName,
    required this.customerId,
    this.customerName,
    this.customerEmail,
    this.assigneeId,
    this.assigneeName,
    this.teamId,
    this.teamName,
    required this.createdAt,
    required this.updatedAt,
    this.assignedAt,
    this.firstResponseAt,
    this.resolvedAt,
    this.closedAt,
    this.slaDeadline,
    this.tags = const [],
    this.metadata,
    this.source = TicketSource.mobile,
  });

  /// Check if ticket is overdue
  bool get isOverdue {
    if (slaDeadline == null) return false;
    return DateTime.now().isAfter(slaDeadline!) && !isResolved;
  }

  /// Check if ticket is resolved
  bool get isResolved => status == TicketStatus.resolved || status == TicketStatus.closed;

  /// Check if ticket is active
  bool get isActive => status == TicketStatus.open || status == TicketStatus.inProgress;

  /// Check if ticket is assigned
  bool get isAssigned => assigneeId != null;

  /// Get time until SLA deadline
  Duration? get timeToSlaDeadline {
    if (slaDeadline == null) return null;
    final now = DateTime.now();
    if (now.isAfter(slaDeadline!)) return Duration.zero;
    return slaDeadline!.difference(now);
  }

  /// Get age of ticket
  Duration get age => DateTime.now().difference(createdAt);

  /// Copy with method for immutability
  Ticket copyWith({
    String? id,
    String? ticketNumber,
    String? title,
    String? description,
    TicketStatus? status,
    TicketPriority? priority,
    String? categoryId,
    String? categoryName,
    String? customerId,
    String? customerName,
    String? customerEmail,
    String? assigneeId,
    String? assigneeName,
    String? teamId,
    String? teamName,
    DateTime? createdAt,
    DateTime? updatedAt,
    DateTime? assignedAt,
    DateTime? firstResponseAt,
    DateTime? resolvedAt,
    DateTime? closedAt,
    DateTime? slaDeadline,
    List<String>? tags,
    Map<String, dynamic>? metadata,
    TicketSource? source,
  }) {
    return Ticket(
      id: id ?? this.id,
      ticketNumber: ticketNumber ?? this.ticketNumber,
      title: title ?? this.title,
      description: description ?? this.description,
      status: status ?? this.status,
      priority: priority ?? this.priority,
      categoryId: categoryId ?? this.categoryId,
      categoryName: categoryName ?? this.categoryName,
      customerId: customerId ?? this.customerId,
      customerName: customerName ?? this.customerName,
      customerEmail: customerEmail ?? this.customerEmail,
      assigneeId: assigneeId ?? this.assigneeId,
      assigneeName: assigneeName ?? this.assigneeName,
      teamId: teamId ?? this.teamId,
      teamName: teamName ?? this.teamName,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      assignedAt: assignedAt ?? this.assignedAt,
      firstResponseAt: firstResponseAt ?? this.firstResponseAt,
      resolvedAt: resolvedAt ?? this.resolvedAt,
      closedAt: closedAt ?? this.closedAt,
      slaDeadline: slaDeadline ?? this.slaDeadline,
      tags: tags ?? this.tags,
      metadata: metadata ?? this.metadata,
      source: source ?? this.source,
    );
  }

  @override
  List<Object?> get props => [
        id,
        ticketNumber,
        title,
        description,
        status,
        priority,
        categoryId,
        categoryName,
        customerId,
        customerName,
        customerEmail,
        assigneeId,
        assigneeName,
        teamId,
        teamName,
        createdAt,
        updatedAt,
        assignedAt,
        firstResponseAt,
        resolvedAt,
        closedAt,
        slaDeadline,
        tags,
        metadata,
        source,
      ];
}

/// Ticket status enumeration
enum TicketStatus {
  open,
  inProgress,
  pending,
  resolved,
  closed,
}

/// Extension for TicketStatus
extension TicketStatusExtension on TicketStatus {
  String get value {
    switch (this) {
      case TicketStatus.open:
        return 'open';
      case TicketStatus.inProgress:
        return 'in_progress';
      case TicketStatus.pending:
        return 'pending';
      case TicketStatus.resolved:
        return 'resolved';
      case TicketStatus.closed:
        return 'closed';
    }
  }

  String get displayName {
    switch (this) {
      case TicketStatus.open:
        return 'Open';
      case TicketStatus.inProgress:
        return 'In Progress';
      case TicketStatus.pending:
        return 'Pending';
      case TicketStatus.resolved:
        return 'Resolved';
      case TicketStatus.closed:
        return 'Closed';
    }
  }

  static TicketStatus fromString(String value) {
    switch (value.toLowerCase()) {
      case 'open':
        return TicketStatus.open;
      case 'in_progress':
        return TicketStatus.inProgress;
      case 'pending':
        return TicketStatus.pending;
      case 'resolved':
        return TicketStatus.resolved;
      case 'closed':
        return TicketStatus.closed;
      default:
        return TicketStatus.open;
    }
  }
}

/// Ticket priority enumeration
enum TicketPriority {
  low,
  medium,
  high,
  critical,
}

/// Extension for TicketPriority
extension TicketPriorityExtension on TicketPriority {
  String get value {
    switch (this) {
      case TicketPriority.low:
        return 'low';
      case TicketPriority.medium:
        return 'medium';
      case TicketPriority.high:
        return 'high';
      case TicketPriority.critical:
        return 'critical';
    }
  }

  String get displayName {
    switch (this) {
      case TicketPriority.low:
        return 'Low';
      case TicketPriority.medium:
        return 'Medium';
      case TicketPriority.high:
        return 'High';
      case TicketPriority.critical:
        return 'Critical';
    }
  }

  int get level {
    switch (this) {
      case TicketPriority.low:
        return 1;
      case TicketPriority.medium:
        return 2;
      case TicketPriority.high:
        return 3;
      case TicketPriority.critical:
        return 4;
    }
  }

  static TicketPriority fromString(String value) {
    switch (value.toLowerCase()) {
      case 'low':
        return TicketPriority.low;
      case 'medium':
        return TicketPriority.medium;
      case 'high':
        return TicketPriority.high;
      case 'critical':
        return TicketPriority.critical;
      default:
        return TicketPriority.medium;
    }
  }
}

/// Ticket source enumeration
enum TicketSource {
  web,
  mobile,
  email,
  phone,
  chat,
}

/// Extension for TicketSource
extension TicketSourceExtension on TicketSource {
  String get value {
    switch (this) {
      case TicketSource.web:
        return 'web';
      case TicketSource.mobile:
        return 'mobile';
      case TicketSource.email:
        return 'email';
      case TicketSource.phone:
        return 'phone';
      case TicketSource.chat:
        return 'chat';
    }
  }

  String get displayName {
    switch (this) {
      case TicketSource.web:
        return 'Web Portal';
      case TicketSource.mobile:
        return 'Mobile App';
      case TicketSource.email:
        return 'Email';
      case TicketSource.phone:
        return 'Phone';
      case TicketSource.chat:
        return 'Chat';
    }
  }

  static TicketSource fromString(String value) {
    switch (value.toLowerCase()) {
      case 'web':
        return TicketSource.web;
      case 'mobile':
        return TicketSource.mobile;
      case 'email':
        return TicketSource.email;
      case 'phone':
        return TicketSource.phone;
      case 'chat':
        return TicketSource.chat;
      default:
        return TicketSource.mobile;
    }
  }
}
